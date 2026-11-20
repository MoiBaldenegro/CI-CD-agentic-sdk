import type { AgentEvent } from '../AgentEvent.js';
import type { AgentKind } from '../value-objects/agent/AgentKind.vo.js';

export interface AgentSessionRequest {
  readonly prompt: string;
  /** Carpeta del proyecto (ya validada dentro de work-directory). */
  readonly workingDirectory: string;
  readonly model: string | null;
  readonly systemPrompt: string;
  readonly signal?: AbortSignal;
}

export interface AgentSessionOutcome {
  readonly ok: boolean;
  readonly text: string;
  readonly sessionId: string | null;
  readonly costUsd: number | null;
  readonly error: string | null;
  readonly timedOut: boolean;
  /** El agente dejó de responder (proveedor caído o sin cuota): no es culpa del issue. */
  readonly stalled: boolean;
}

/** Lanza sesiones efímeras de los CLIs de agente (suscripción) y emite sus eventos. */
export interface AgentGateway {
  readonly defaultKind: AgentKind;
  defaultModel(kind: AgentKind): string | null;
  runSession(
    kind: AgentKind,
    request: AgentSessionRequest,
    onEvent: (event: AgentEvent) => void,
  ): Promise<AgentSessionOutcome>;
}
