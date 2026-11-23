import { Injectable } from '@nestjs/common';
import type { RunEventStream, StoredRunEvent } from 'lib/factory';

interface LiveRun {
  readonly listeners: Set<(event: StoredRunEvent) => void>;
  readonly closers: Set<() => void>;
}

/** Eventos en vivo de las corridas en curso (para el stream SSE de cada corrida). */
@Injectable()
export class InMemoryRunEventStream implements RunEventStream {
  private readonly live = new Map<string, LiveRun>();

  open(runId: string): void {
    this.live.set(runId, { listeners: new Set(), closers: new Set() });
  }

  push(runId: string, event: StoredRunEvent): void {
    for (const listener of this.live.get(runId)?.listeners ?? [])
      listener(event);
  }

  close(runId: string): void {
    const run = this.live.get(runId);
    this.live.delete(runId);
    for (const closer of run?.closers ?? []) closer();
  }

  subscribe(
    runId: string,
    onEvent: (event: StoredRunEvent) => void,
    onClose: () => void,
  ): (() => void) | null {
    const run = this.live.get(runId);
    if (!run) return null;
    run.listeners.add(onEvent);
    run.closers.add(onClose);
    return () => {
      run.listeners.delete(onEvent);
      run.closers.delete(onClose);
    };
  }
}
