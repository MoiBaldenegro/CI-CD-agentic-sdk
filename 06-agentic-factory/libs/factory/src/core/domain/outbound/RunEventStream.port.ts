import type { StoredRunEvent } from '../AgentEvent.js';

/** Eventos en vivo de las corridas en curso. */
export interface RunEventStream {
  open(runId: string): void;
  push(runId: string, event: StoredRunEvent): void;
  close(runId: string): void;
  /** null si la corrida no está en vivo. onClose se llama al terminar. */
  subscribe(
    runId: string,
    onEvent: (event: StoredRunEvent) => void,
    onClose: () => void,
  ): (() => void) | null;
}
