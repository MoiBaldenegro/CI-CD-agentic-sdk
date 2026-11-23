import { Logger } from '@nestjs/common';
import type { NewIssuePrimitives } from '../../../domain/Issue.entity.js';
import {
  requireRepository,
  type ProjectPrimitives,
} from '../../../domain/Project.entity.js';
import type {
  ContinuousIntegration,
  FailingWorkflowRun,
} from '../../../domain/outbound/ContinuousIntegration.port.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import { readyIssueLabels } from '../../../domain/services/IssueBacklogProtocol.js';
import { IssuePriority } from '../../../domain/value-objects/issue/IssuePriority.vo.js';

/** Cada cuánto se consulta el CI de un proyecto (cada consulta es una llamada a GitHub). */
export const CI_CHECK_INTERVAL_MS = 5 * 60 * 1_000;

/** Marca invisible que identifica el issue abierto por un workflow en rojo. */
export function ciIssueMarker(workflow: string): string {
  return `<!-- factory-ci:${workflow} -->`;
}

/**
 * La fábrica verifica en local, pero el CI de GitHub puede usar otro entorno
 * (otra versión de Node, otro sistema). Si un workflow queda en rojo en la rama
 * base, abre un issue p0 con el error para que un agente lo arregle. Un solo
 * issue abierto por workflow: no se duplica mientras siga sin resolver.
 */
export class WatchContinuousIntegrationUseCase {
  private readonly logger = new Logger(WatchContinuousIntegrationUseCase.name);
  private readonly lastCheck = new Map<string, number>();

  constructor(
    private readonly continuousIntegration: ContinuousIntegration,
    private readonly issueBoardService: IssueBoardServicePort,
    private readonly now: () => number = Date.now,
  ) {}

  /** Devuelve los números de los issues abiertos en esta vuelta. */
  async execute(project: ProjectPrimitives): Promise<number[]> {
    const last = this.lastCheck.get(project.id) ?? -Infinity;
    if (this.now() - last < CI_CHECK_INTERVAL_MS) return [];
    this.lastCheck.set(project.id, this.now());

    const failing = await this.continuousIntegration.failingRuns(
      requireRepository(project),
    );
    if (failing.length === 0) return [];

    const open = await this.issueBoardService.openIssues(project);
    const created: number[] = [];
    for (const run of failing) {
      if (
        open.some((issue) => issue.body.includes(ciIssueMarker(run.workflow)))
      )
        continue;
      const number = await this.issueBoardService.create(
        project,
        ciFailureIssue(run),
      );
      this.logger.warn(
        `${project.slug}: CI «${run.workflow}» en rojo → #${number}`,
      );
      created.push(number);
    }
    return created;
  }
}

export function ciFailureIssue(run: FailingWorkflowRun): NewIssuePrimitives {
  return {
    title: `CI en rojo: ${run.workflow} (${run.sha.slice(0, 7)})`,
    body: [
      `El workflow **${run.workflow}** falla en la rama base desde el commit \`${run.sha.slice(0, 7)}\` («${run.title}»).`,
      '',
      `Ejecución: ${run.url}`,
      '',
      'Últimas líneas de los pasos que fallaron:',
      '',
      '```',
      run.logTail || '(GitHub no devolvió el log)',
      '```',
      '',
      'Arregla la causa para que el workflow vuelva a verde. No desactives ni saltes pasos del CI para que pase;',
      'si el fallo es del entorno del CI (versiones, sistema), alinéalo con lo que el proyecto declara.',
      '',
      ciIssueMarker(run.workflow),
    ].join('\n'),
    labels: readyIssueLabels('bug', IssuePriority.from('p0')),
  };
}
