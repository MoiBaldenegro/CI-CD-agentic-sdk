import type { ProjectPrimitives } from '../../Project.entity.js';
import type { RunPrimitives } from '../../Run.entity.js';
import type { PublishResult } from '../../outbound/RepositoryHost.port.js';
import type { VerifyResult } from '../../outbound/ProjectVerifier.port.js';
import type { AgentKind } from '../../value-objects/agent/AgentKind.vo.js';
import type { IssueRole } from '../../value-objects/issue/IssueRole.vo.js';
import type { RunOutcome } from '../../value-objects/run/RunOutcome.vo.js';

export interface LaunchRunRequest {
  readonly prompt: string;
  /** null = el agente del proyecto o el de la fábrica. */
  readonly agent?: AgentKind | null;
  /** null = el modelo por defecto del agente. */
  readonly model?: string | null;
  readonly issueNumber?: number;
  readonly role?: IssueRole;
  readonly commitMessage?: string;
  /** Correr la suite de tests antes de publicar (si falla, no publica). */
  readonly verify?: boolean;
}

export interface RunReport {
  readonly run: RunPrimitives;
  /** Resultado de publicar en GitHub (null si no aplica o no se publicó). */
  readonly publish: PublishResult | null;
  /** Resultado de la suite de tests (null si no se pidió o el agente falló). */
  readonly verify: VerifyResult | null;
  /** El agente no respondió: el issue no tiene la culpa y el agente se enfría. */
  readonly agentUnavailable: boolean;
}

export interface LaunchedRun {
  readonly run: RunPrimitives;
  /** Se resuelve cuando la corrida termina (nunca rechaza). */
  readonly finished: Promise<RunReport>;
}

/**
 * Ejecuta sesiones de agente sobre la carpeta de un proyecto: sincroniza el
 * clon, corre el agente, verifica con los tests y publica en GitHub.
 */
export interface RunExecutionServicePort {
  launch(
    project: ProjectPrimitives,
    request: LaunchRunRequest,
  ): Promise<LaunchedRun>;
  agentFor(project: ProjectPrimitives): AgentKind;
  isBusy(projectId: string): boolean;
  activeCount(): number;
  cancel(runId: string): boolean;
  conclude(run: RunPrimitives, outcome: RunOutcome): Promise<void>;
  /**
   * Publica la fase actual en `.factory/project.yml` del repo, para que el
   * repo diga lo mismo que la base aunque no haya otra corrida. Devuelve el
   * commit o null (sin repo, proyecto ocupado o sin cambios).
   */
  recordPhase(project: ProjectPrimitives): Promise<string | null>;
  /** Corridas "running" de un arranque anterior pasan a interrupted. */
  interruptStale(): Promise<number>;
  /** Cancela todas las corridas en curso (apagado del servidor). */
  abortAll(): void;
}
