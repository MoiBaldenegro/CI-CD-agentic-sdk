import type { RepositoryRef } from '../value-objects/project/RepositoryRef.vo.js';

/** Última ejecución terminada de un workflow que acabó en rojo. */
export interface FailingWorkflowRun {
  readonly workflow: string;
  readonly runId: string;
  readonly sha: string;
  readonly title: string;
  readonly url: string;
  /** Últimas líneas de los pasos que fallaron (sin colores ni marcas de tiempo). */
  readonly logTail: string;
}

/** CI del repo de un proyecto (GitHub Actions). */
export interface ContinuousIntegration {
  /**
   * Workflows cuya ejecución terminada más reciente en la rama base falló.
   * Un workflow que ya volvió a verde no aparece.
   */
  failingRuns(repo: RepositoryRef): Promise<FailingWorkflowRun[]>;
}
