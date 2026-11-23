import { Logger } from '@nestjs/common';
import type { IssuePrimitives } from '../../../domain/Issue.entity.js';
import {
  Project,
  type ProjectPrimitives,
} from '../../../domain/Project.entity.js';
import type { RunPrimitives } from '../../../domain/Run.entity.js';
import type { FactoryEventPublisher } from '../../../domain/outbound/FactoryEventPublisher.port.js';
import type { ProjectWorkspace } from '../../../domain/outbound/ProjectWorkspace.port.js';
import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type {
  RunExecutionServicePort,
  RunReport,
} from '../../../domain/services/contracts/RunExecutionService.port.js';
import {
  parseIssueResult,
  type IssueResult,
} from '../../../domain/services/IssueAgentProtocol.js';
import { planNewIssues } from '../../../domain/services/IssueBacklogProtocol.js';
import {
  evaluateProductionReadiness,
  formatReadinessChecks,
  isProductionReady,
  readinessFixIssue,
} from '../../../domain/services/ProductionReadiness.js';
import { RESULT_FILE } from '../../../domain/services/SessionMemoryProtocol.js';
import { IssueRole } from '../../../domain/value-objects/issue/IssueRole.vo.js';
import { IssueStatus } from '../../../domain/value-objects/issue/IssueStatus.vo.js';
import { ProjectPhase } from '../../../domain/value-objects/project/ProjectPhase.vo.js';
import {
  RUN_OUTCOME,
  RunOutcome,
} from '../../../domain/value-objects/run/RunOutcome.vo.js';
import type { FactorySettings } from '../../FactorySettings.js';

interface Failure {
  readonly outcome: RunOutcome;
  readonly detail: string;
}

/**
 * Lleva el issue a su estado final según lo que dejó el agente:
 * reintenta fallos, pausa para el humano, abre los siguientes issues y
 * avanza la fase del proyecto.
 */
export class ConcludeIssueRunUseCase {
  private readonly logger = new Logger(ConcludeIssueRunUseCase.name);

  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
    private readonly runExecutionService: RunExecutionServicePort,
    private readonly runRepository: RunRepository,
    private readonly workspace: ProjectWorkspace,
    private readonly events: FactoryEventPublisher,
    private readonly settings: FactorySettings,
  ) {}

  async execute(
    slug: string,
    issue: IssuePrimitives,
    report: RunReport,
  ): Promise<void> {
    // La fase pudo cambiar mientras corría el agente.
    let project = await this.projectPersistenceService.getBySlug(slug);
    const { run, publish, verify } = report;
    const role = IssueRole.fromLabels(issue.labels);
    const commitLine = publish?.commitSha
      ? `Commit: ${publish.commitSha}`
      : 'Sin cambios publicados.';
    const raw =
      run.status === 'succeeded'
        ? await this.workspace.takeResult(project.directory)
        : null;
    const result = raw === null ? null : parseIssueResult(raw, role);

    // 0. El proveedor del agente no respondió: el issue vuelve a la cola sin
    // contar intento; la vuelta del orquestador enfría ese agente.
    if (report.agentUnavailable) {
      await this.runExecutionService.conclude(
        run,
        RunOutcome.of(RUN_OUTCOME.AGENT_UNAVAILABLE),
      );
      await this.issueBoardService.setStatus(
        project,
        issue,
        IssueStatus.ready(),
      );
      this.logger.warn(
        `#${issue.number} de ${slug}: ${run.agent} no respondió; vuelve a la cola sin contar intento`,
      );
      return;
    }

    // 1. Fallos recuperables: se reintenta hasta maxAttempts.
    const failure = this.failureOf(report, result, commitLine);
    if (failure) {
      await this.retryOrAskHuman(project, issue, run, failure);
      return;
    }
    const outcome = result as IssueResult;

    // 2. Secretos en el diff: nunca se publica, siempre al humano.
    if (publish && publish.secrets.length > 0) {
      await this.runExecutionService.conclude(
        run,
        RunOutcome.of(RUN_OUTCOME.SECRETS),
      );
      await this.issueBoardService.transition(
        project,
        issue,
        IssueStatus.needsHuman(),
        `**Push bloqueado:** el cambio parece contener secretos:\n\n${publish.secrets.map((s) => `- \`${s.file}\`: ${s.kind}`).join('\n')}\n\nNo se publicó nada. Revisa el issue, comenta y lo retomo (los secretos van en \`.env\`, que no se commitea).`,
      );
      return;
    }

    if (publish && publish.foreignAuthors.length > 0) {
      await this.runExecutionService.conclude(
        run,
        RunOutcome.of(RUN_OUTCOME.FOREIGN_AUTHOR),
      );
      await this.issueBoardService.transition(
        project,
        issue,
        IssueStatus.review(),
        `Atención: hay commits firmados con otra identidad (${publish.foreignAuthors.join(', ')}). Revísalos antes de seguir.\n\n${outcome.summary}\n\n${commitLine}`,
      );
      return;
    }

    if (outcome.status === 'needs-human') {
      await this.runExecutionService.conclude(
        run,
        RunOutcome.of(RUN_OUTCOME.NEEDS_HUMAN),
      );
      await this.issueBoardService.transition(
        project,
        issue,
        IssueStatus.needsHuman(),
        `**Necesito ayuda humana.**\n\n${outcome.humanRequest ?? 'El agente no explicó qué necesita.'}\n\n${outcome.summary}\n\n${commitLine}\n\nResponde con un comentario en este issue (o desde el dashboard) y lo retomo solo.`,
      );
      return;
    }

    if (outcome.status === 'blocked') {
      await this.runExecutionService.conclude(
        run,
        RunOutcome.of(RUN_OUTCOME.BLOCKED),
      );
      await this.issueBoardService.transition(
        project,
        issue,
        IssueStatus.blocked(),
        `**Bloqueado.**\n\n${outcome.summary}\n\n${commitLine}`,
      );
      return;
    }

    // 3. Hecho: siguientes issues, fase y cierre.
    await this.runExecutionService.conclude(
      run,
      RunOutcome.of(RUN_OUTCOME.DONE),
    );
    const phase = ProjectPhase.from(project.phase);
    const created = phase.opensFollowUpIssues()
      ? await this.openNextIssues(project, issue, outcome)
      : [];
    const notes: string[] = [];

    if (role.isDiscovery() && phase.value === 'discovery') {
      project = await this.advance(project, ProjectPhase.planning());
      notes.push('Fase del proyecto: **planning**.');
    }

    if (role.isPlanner()) {
      project = await this.concludePlanner(
        project,
        issue,
        outcome,
        report,
        created,
        notes,
      );
    }

    if (!phase.opensFollowUpIssues() && outcome.nextIssues.length > 0) {
      notes.push(
        `En mantenimiento no se abren issues solos. Sugerencias del agente:\n${outcome.nextIssues.map((next) => `- ${next.title}`).join('\n')}`,
      );
    }

    await this.issueBoardService.comment(
      project,
      issue.number,
      [
        outcome.summary || 'Hecho.',
        '',
        commitLine,
        verify?.ran ? `Tests: ✅ \`${verify.command}\`` : '',
        created.length > 0
          ? `Siguientes: ${created.map((number) => `#${number}`).join(', ')}`
          : '',
        ...notes.map((note) => `\n${note}`),
      ]
        .filter(Boolean)
        .join('\n'),
    );
    await this.issueBoardService.close(project, issue, created);
    this.logger.log(
      `#${issue.number} de ${project.slug} cerrado; siguientes: ${created.join(', ') || 'ninguno'}`,
    );

    await this.idleGuard(project);
  }

  private failureOf(
    report: RunReport,
    result: IssueResult | null,
    commitLine: string,
  ): Failure | null {
    const { run, verify } = report;
    if (run.status !== 'succeeded') {
      return {
        outcome: RunOutcome.of(RUN_OUTCOME.FAILED),
        detail: `La corrida falló:\n\n\`\`\`\n${(run.error ?? 'sin detalle').slice(0, 1500)}\n\`\`\``,
      };
    }
    if (verify && !verify.ok) {
      return {
        outcome: RunOutcome.of(RUN_OUTCOME.TESTS_FAILED),
        detail: `Los tests fallan (\`${verify.command}\`), así que no se publicó nada:\n\n\`\`\`\n${verify.output.slice(-2500)}\n\`\`\``,
      };
    }
    if (!result) {
      return {
        outcome: RunOutcome.of(RUN_OUTCOME.NO_RESULT),
        detail: `El agente terminó sin dejar \`${RESULT_FILE}\` válido.\n\n${commitLine}\n\n${(run.resultText ?? '').slice(0, 2000)}`,
      };
    }
    return null;
  }

  private async retryOrAskHuman(
    project: ProjectPrimitives,
    issue: IssuePrimitives,
    run: RunPrimitives,
    failure: Failure,
  ): Promise<void> {
    const { maxAttempts } = this.settings.orchestrator;
    await this.runExecutionService.conclude(run, failure.outcome);

    // Las corridas sin respuesta del proveedor no cuentan como intento.
    const recent = (
      await this.runRepository.findByIssue(
        project.id,
        issue.number,
        maxAttempts * 4,
      )
    ).filter((previous) => previous.outcome !== RUN_OUTCOME.AGENT_UNAVAILABLE);
    const attempts = countLeading(recent, (previous) =>
      RunOutcome.isRecoverableFailure(previous.outcome),
    );

    if (attempts < maxAttempts) {
      await this.issueBoardService.transition(
        project,
        issue,
        IssueStatus.ready(),
        `Intento ${attempts} de ${maxAttempts} sin éxito; lo reintento.\n\n${failure.detail}`,
      );
      return;
    }
    await this.issueBoardService.transition(
      project,
      issue,
      IssueStatus.needsHuman(),
      `**Necesito ayuda humana:** ${attempts} intentos seguidos fallaron.\n\n${failure.detail}\n\nCuando lo revises, comenta aquí y lo retomo.`,
    );
  }

  private async concludePlanner(
    project: ProjectPrimitives,
    issue: IssuePrimitives,
    outcome: IssueResult,
    report: RunReport,
    created: number[],
    notes: string[],
  ): Promise<ProjectPrimitives> {
    const phase = ProjectPhase.from(project.phase);

    if (outcome.productionReady) {
      const open = (
        await this.issueBoardService.openIssues(project, true)
      ).filter((other) => other.number !== issue.number);
      const checks = evaluateProductionReadiness({
        testsRan: report.verify?.ran === true,
        testsOk: report.verify?.ok === true,
        testCommand: report.verify?.command ?? null,
        readme: await this.workspace.readFile(project.directory, 'README.md'),
        hasVision:
          (await this.workspace.readFile(
            project.directory,
            'docs/vision.md',
          )) !== null,
        openIssues: open,
      });

      if (isProductionReady(checks)) {
        notes.push(
          `**Production-ready.** Checklist:\n${formatReadinessChecks(checks)}\n\nEl proyecto pasa a **mantenimiento**: solo se trabajarán issues nuevos.`,
        );
        return this.advance(project, ProjectPhase.maintenance());
      }

      created.push(
        await this.issueBoardService.create(project, readinessFixIssue(checks)),
      );
      notes.push(
        `El planificador lo declaró listo, pero el checklist falla:\n${formatReadinessChecks(checks)}`,
      );
      return phase.value === 'planning'
        ? this.advance(project, ProjectPhase.building())
        : project;
    }

    let current = project;
    if (phase.value === 'planning') {
      current = await this.advance(project, ProjectPhase.building());
      notes.push('Fase del proyecto: **building**.');
    }
    if (created.length === 0 && phase.opensFollowUpIssues()) {
      notes.push(
        'El planificador no propuso trabajo ni declaró el producto listo: **pauso el autopilot** hasta que decidas.',
      );
      current = await this.pause(
        current,
        'El planificador no propuso trabajo ni declaró el producto listo.',
      );
    }
    return current;
  }

  /** N corridas seguidas sin publicar nada pausan el proyecto (posible bucle). */
  private async idleGuard(project: ProjectPrimitives): Promise<void> {
    const { maxIdleRuns } = this.settings.orchestrator;
    const recent = await this.runRepository.findByProject(
      project.id,
      maxIdleRuns,
    );
    if (
      recent.length >= maxIdleRuns &&
      recent.every(
        (run) => run.outcome === RUN_OUTCOME.DONE && run.commitSha === null,
      )
    ) {
      await this.pause(
        project,
        `${maxIdleRuns} corridas seguidas sin cambios: posible bucle.`,
      );
      this.logger.warn(
        `${project.slug}: autopilot pausado por ${maxIdleRuns} corridas sin cambios`,
      );
    }
  }

  private async openNextIssues(
    project: ProjectPrimitives,
    parent: IssuePrimitives,
    result: IssueResult,
  ): Promise<number[]> {
    const open = (
      await this.issueBoardService.openIssues(project, true)
    ).filter((other) => other.number !== parent.number);
    const planned = planNewIssues(
      result.nextIssues,
      open,
      this.settings.orchestrator.maxOpenIssues,
      parent.number,
    );
    const created: number[] = [];
    for (const issue of planned) {
      created.push(await this.issueBoardService.create(project, issue));
    }
    return created;
  }

  private async advance(
    project: ProjectPrimitives,
    phase: ProjectPhase,
  ): Promise<ProjectPrimitives> {
    const advanced = await this.saveAutomatic(
      Project.fromPrimitives(project).advanceTo(phase),
    );
    await this.runExecutionService.recordPhase(advanced);
    return advanced;
  }

  private async pause(
    project: ProjectPrimitives,
    reason: string,
  ): Promise<ProjectPrimitives> {
    return this.saveAutomatic(
      Project.fromPrimitives(project).pauseAutopilot(reason),
    );
  }

  private async saveAutomatic(
    project: ProjectPrimitives,
  ): Promise<ProjectPrimitives> {
    await this.projectPersistenceService.save(project);
    this.events.emit('project.updated', project.slug, {
      phase: project.phase,
      autopilot: project.autopilot,
      pausedReason: project.pausedReason,
    });
    return project;
  }
}

function countLeading<T>(
  items: readonly T[],
  predicate: (item: T) => boolean,
): number {
  let count = 0;
  for (const item of items) {
    if (!predicate(item)) break;
    count += 1;
  }
  return count;
}
