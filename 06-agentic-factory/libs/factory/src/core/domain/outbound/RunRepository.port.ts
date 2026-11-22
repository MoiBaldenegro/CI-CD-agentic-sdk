import type { StoredRunEvent } from '../AgentEvent.js';
import type { RunPrimitives } from '../Run.entity.js';

export interface RateLimitSnapshot {
  readonly utilization: number | null;
  /** Segundos epoch en que se renueva la ventana. */
  readonly resetsAt: number | null;
  readonly status: string;
}

export interface RunRepository {
  save(run: RunPrimitives): Promise<void>;
  getById(id: string): Promise<RunPrimitives | null>;
  /** Más reciente primero. */
  findByProject(projectId: string, take: number): Promise<RunPrimitives[]>;
  /** Más reciente primero. */
  findByIssue(
    projectId: string,
    issueNumber: number,
    take: number,
  ): Promise<RunPrimitives[]>;
  findRunning(): Promise<RunPrimitives[]>;
  hasRunning(projectId: string): Promise<boolean>;
  countStartedSince(projectId: string, since: Date): Promise<number>;
  /** Inicio de las corridas desde `since`, de la más antigua a la más reciente. */
  startTimesSince(projectId: string, since: Date): Promise<Date[]>;
  /** Marca como interrumpidas las corridas que quedaron en curso. */
  interruptRunning(reason: string): Promise<number>;

  appendEvent(runId: string, event: StoredRunEvent): Promise<void>;
  eventsAfter(
    runId: string,
    afterSeq: number,
    take: number,
  ): Promise<StoredRunEvent[]>;
  /** Último reporte de una ventana conocida de la suscripción (five_hour, seven_day...). */
  latestRateLimit(): Promise<RateLimitSnapshot | null>;
  /** Fin (ISO) de la última corrida de ese agente que terminó sin respuesta del proveedor. */
  latestAgentUnavailable(agent: string): Promise<string | null>;
}
