import { Logger } from '@nestjs/common';
import type { IssuePrimitives } from '../../../domain/Issue.entity.js';
import {
  requireRepository,
  type ProjectPrimitives,
} from '../../../domain/Project.entity.js';
import type { FactoryEventPublisher } from '../../../domain/outbound/FactoryEventPublisher.port.js';
import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type { RunExecutionServicePort } from '../../../domain/services/contracts/RunExecutionService.port.js';
import { buildIssuePrompt } from '../../../domain/services/IssueAgentProtocol.js';
import {
  activeIssues,
  backlogReviewIssue,
  humanAnswered,
  pickNextIssue,
  untriaged,
} from '../../../domain/services/IssueBacklogProtocol.js';
import { IssueRole } from '../../../domain/value-objects/issue/IssueRole.vo.js';
import {
  ISSUE_STATUS_LABEL_PREFIX,
  IssueStatus,
} from '../../../domain/value-objects/issue/IssueStatus.vo.js';
import { ProjectPhase } from '../../../domain/value-objects/project/ProjectPhase.vo.js';
import type { FactorySettings } from '../../FactorySettings.js';
import type { ConcludeIssueRunUseCase } from './ConcludeIssueRun.use-case.js';
import type { GetRateLimitPauseUseCase } from './GetRateLimitPause.use-case.js';
import type { WatchContinuousIntegrationUseCase } from './WatchContinuousIntegration.use-case.js';

export interface TickAction {
  readonly project: string;
  readonly action:
    | 'started'
    | 'skipped'
    | 'recovered'
    | 'resumed'
    | 'triaged'
    | 'planned'
    | 'ci-failed';
  readonly detail: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Una vuelta del bucle de la fábrica. Por proyecto con autopilot (el que
 * lleva más tiempo sin correr va primero):
 * 1. retoma issues needs-human que el humano ya respondió;
 * 2. toma los issues abiertos por personas (triaje);
 *    y, si el CI de GitHub quedó en rojo, abre un issue p0 con el error;
 * 3. lanza una sesión con el issue factory:ready más prioritario;
 * 4. si el backlog quedó vacío en building, despierta al planificador.
 * Al terminar la corrida, ConcludeIssueRun decide el estado del issue.
 */
export class RunOrchestratorTickUseCase {
  private readonly logger = new Logger(RunOrchestratorTickUseCase.name);
  private ticking = false;
  private lastPause: string | null = null;
  private readonly recovered = new Set<string>();

  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
    private readonly runExecutionService: RunExecutionServicePort,
    private readonly runRepository: RunRepository,
    private readonly getRateLimitPause: GetRateLimitPauseUseCase,
    private readonly concludeIssueRun: ConcludeIssueRunUseCase,
    private readonly events: FactoryEventPublisher,
    private readonly settings: FactorySettings,
    private readonly watchContinuousIntegration: WatchContinuousIntegrationUseCase | null = null,
  ) {}

  async execute(): Promise<TickAction[]> {
    if (this.ticking) return [];
    this.ticking = true;
    const actions: TickAction[] = [];

    try {
      const pause = await this.getRateLimitPause.execute();
      this.announcePause(pause);

      for (const project of await this.fairOrder()) {
        if (
          project.repository === null ||
          ProjectPhase.from(project.phase).isStopped()
        )
          continue;
        try {
          actions.push(...(await this.tickProject(project, pause)));
        } catch (error: unknown) {
          const message =
            error instanceof Error ? error.message : String(error);
          this.logger.error(`Proyecto ${project.slug}: ${message}`);
          actions.push({
            project: project.slug,
            action: 'skipped',
            detail: message.slice(0, 300),
          });
        }
      }
    } finally {
      this.ticking = false;
    }
    return actions;
  }

  /** Reparto justo: primero el proyecto que lleva más tiempo sin correr. */
  private async fairOrder(): Promise<ProjectPrimitives[]> {
    const projects = await this.projectPersistenceService.findWithAutopilot();
    const lastRun = new Map<string, number>();
    for (const project of projects) {
      const [last] = await this.runRepository.findByProject(project.id, 1);
      lastRun.set(project.id, last ? Date.parse(last.startedAt) : 0);
    }
    return projects.sort(
      (a, b) => (lastRun.get(a.id) ?? 0) - (lastRun.get(b.id) ?? 0),
    );
  }

  private async tickProject(
    project: ProjectPrimitives,
    pause: string | null,
  ): Promise<TickAction[]> {
    const actions: TickAction[] = [];
    const action = (kind: TickAction['action'], detail: string) =>
      actions.push({ project: project.slug, action: kind, detail });
    const busy = this.runExecutionService.isBusy(project.id);

    // Repos de versiones anteriores: crea las etiquetas nuevas.
    await this.issueBoardService.ensureLabels(project);
    let open = await this.issueBoardService.openIssues(project, true);
    let changed = false;

    if (!this.recovered.has(project.id) && !busy) {
      // Issues que quedaron in-progress de un arranque anterior.
      for (const issue of open.filter(
        (i) => IssueStatus.fromLabels(i.labels)?.value === 'in-progress',
      )) {
        await this.issueBoardService.transition(
          project,
          issue,
          IssueStatus.ready(),
          'La fábrica se reinició durante este trabajo; vuelve a la cola.',
        );
        action('recovered', `#${issue.number}`);
        changed = true;
      }
      this.recovered.add(project.id);
    }

    // Pausa humana: el humano respondió en el issue → vuelve a la cola.
    for (const issue of open.filter(
      (i) => IssueStatus.fromLabels(i.labels)?.value === 'needs-human',
    )) {
      if (
        humanAnswered(
          await this.issueBoardService.comments(project, issue.number),
        )
      ) {
        await this.issueBoardService.transition(
          project,
          issue,
          IssueStatus.ready(),
          'Gracias. Retomo el trabajo con tu respuesta.',
        );
        action('resumed', `#${issue.number}`);
        changed = true;
      }
    }

    // Triaje: issues que abrió una persona sin etiqueta de la fábrica.
    if (this.settings.orchestrator.autoTriage) {
      for (const issue of untriaged(open)) {
        await this.issueBoardService.transition(
          project,
          issue,
          IssueStatus.ready(),
          'La fábrica tomó este issue y lo puso en la cola.',
        );
        action('triaged', `#${issue.number}`);
        changed = true;
      }
    }

    // CI de GitHub: la verificación local no ve su entorno (otra versión de Node, otro sistema).
    if (this.watchContinuousIntegration) {
      try {
        const reported = await this.watchContinuousIntegration.execute(project);
        for (const number of reported) action('ci-failed', `#${number}`);
        if (reported.length > 0) changed = true;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`CI de ${project.slug}: ${message}`);
      }
    }

    if (changed) open = await this.issueBoardService.openIssues(project, true);

    const blocker = await this.launchBlocker(project, busy, pause);
    if (blocker !== null) {
      if (blocker) action('skipped', blocker);
      return actions;
    }

    const issue = pickNextIssue(open);
    if (!issue) {
      // Backlog vacío en building: despierta al planificador (una vez).
      if (
        ProjectPhase.from(project.phase).generatesWork() &&
        activeIssues(open).length === 0
      ) {
        const number = await this.issueBoardService.create(
          project,
          backlogReviewIssue(),
        );
        action('planned', `#${number} revisión del backlog`);
      }
      return actions;
    }

    action('started', await this.launch(project, issue, open));
    return actions;
  }

  /** Por qué no se puede lanzar ahora ('' = ocupado, sin aviso; null = se puede). */
  private async launchBlocker(
    project: ProjectPrimitives,
    busy: boolean,
    pause: string | null,
  ): Promise<string | null> {
    const { maxConcurrent, maxRunsPerProjectPerDay, agentCooldownMs } =
      this.settings.orchestrator;
    if (busy) return '';
    if (this.runExecutionService.activeCount() >= maxConcurrent) {
      return 'tope de corridas simultáneas';
    }
    const agent = this.runExecutionService.agentFor(project);
    if (pause && agent.usesClaudeSubscription()) {
      return pause;
    }
    const unavailableAt = await this.runRepository.latestAgentUnavailable(
      agent.value,
    );
    const retryAt = unavailableAt
      ? Date.parse(unavailableAt) + agentCooldownMs
      : 0;
    if (retryAt > Date.now()) {
      return `${agent.value} no respondió; se reintenta después de ${new Date(retryAt).toISOString()}`;
    }
    const since = new Date(Date.now() - DAY_MS);
    if (
      (await this.runRepository.countStartedSince(project.id, since)) >=
      maxRunsPerProjectPerDay
    ) {
      return 'tope de corridas del día';
    }
    return null;
  }

  private async launch(
    project: ProjectPrimitives,
    issue: IssuePrimitives,
    open: IssuePrimitives[],
  ): Promise<string> {
    const repo = requireRepository(project);
    const role = IssueRole.fromLabels(issue.labels);

    await this.issueBoardService.setStatus(
      project,
      issue,
      IssueStatus.inProgress(),
    );
    const working: IssuePrimitives = {
      ...issue,
      labels: [
        ...issue.labels.filter(
          (label) => !label.startsWith(ISSUE_STATUS_LABEL_PREFIX),
        ),
        IssueStatus.inProgress().label,
      ],
    };

    const comments = await this.issueBoardService.comments(
      project,
      issue.number,
    );
    const launched = await this.runExecutionService.launch(project, {
      prompt: buildIssuePrompt(issue, repo, open, comments),
      issueNumber: issue.number,
      commitMessage: `${issue.title} (#${issue.number})`,
      role,
      verify: true,
    });

    await this.issueBoardService.comment(
      project,
      issue.number,
      `La fábrica tomó este issue (${role.value}): corrida \`${launched.run.id}\` con ${launched.run.agent}${launched.run.model ? ` (${launched.run.model})` : ''}.`,
    );

    void launched.finished
      .then((report) =>
        this.concludeIssueRun.execute(project.slug, working, report),
      )
      .catch((error: unknown) =>
        this.logger.error(
          `No se pudo cerrar #${issue.number} de ${project.slug}: ${String(error)}`,
        ),
      );

    return `#${issue.number} (${role.value}) → ${launched.run.id}`;
  }

  private announcePause(pause: string | null): void {
    if (pause === this.lastPause) return;
    if (pause) {
      this.logger.warn(pause);
      this.events.emit('orchestrator.pause', null, { reason: pause });
    } else {
      this.logger.log('Ventana de la suscripción disponible de nuevo');
      this.events.emit('orchestrator.resume', null, {});
    }
    this.lastPause = pause;
  }
}
