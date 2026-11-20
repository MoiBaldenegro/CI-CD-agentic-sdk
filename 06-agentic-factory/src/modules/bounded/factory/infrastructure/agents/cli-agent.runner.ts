import type { AgentEvent, AgentKindValue } from 'lib/factory';

export interface AgentRunRequest {
  readonly prompt: string;
  /** Carpeta del proyecto (ya validada dentro de work-directory). */
  readonly cwd: string;
  readonly model: string | null;
  readonly systemPrompt: string;
  readonly timeoutMs: number;
  readonly idleTimeoutMs: number;
  readonly signal?: AbortSignal;
}

export interface AgentRunOutcome {
  readonly ok: boolean;
  readonly text: string;
  readonly sessionId: string | null;
  readonly costUsd: number | null;
  readonly error: string | null;
  readonly timedOut: boolean;
  /** El agente dejó de responder (proveedor caído o sin cuota). */
  readonly stalled: boolean;
}

/** Lanza una sesión efímera de un CLI de agente y emite sus eventos en vivo. */
export interface CliAgentRunner {
  readonly kind: AgentKindValue;
  run(
    request: AgentRunRequest,
    onEvent: (event: AgentEvent) => void,
  ): Promise<AgentRunOutcome>;
}

/** Acumula el estado de una corrida a partir de sus eventos. */
export class RunAccumulator {
  sessionId: string | null = null;
  lastText = '';
  result: Extract<AgentEvent, { kind: 'result' }> | null = null;
  errors: string[] = [];
  costUsd: number | null = null;

  /** Devuelve false si el evento es redundante y no debe emitirse. */
  accept(event: AgentEvent): boolean {
    switch (event.kind) {
      case 'session':
        if (this.sessionId !== null) {
          return false;
        }
        this.sessionId = event.sessionId;
        return true;
      case 'text':
        this.lastText = event.text;
        return true;
      case 'result':
        this.result = event;
        if (event.costUsd !== null) {
          this.costUsd = event.costUsd;
        }
        return true;
      case 'error':
        this.errors.push(event.message);
        return true;
      default:
        return true;
    }
  }

  addCost(cost: number | null): void {
    if (cost !== null) {
      this.costUsd = (this.costUsd ?? 0) + cost;
    }
  }
}
