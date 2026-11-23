import { Injectable } from '@nestjs/common';
import type {
  FactoryEvent,
  FactoryEventPublisher,
  FactoryEventType,
} from 'lib/factory';

const KEEP = 200;

/** Bus en memoria de lo que pasa en la fábrica (alimenta el dashboard por SSE). */
@Injectable()
export class InMemoryFactoryEventBus implements FactoryEventPublisher {
  private readonly listeners = new Set<(event: FactoryEvent) => void>();
  private readonly recent: FactoryEvent[] = [];

  emit(
    type: FactoryEventType,
    project: string | null,
    data: Record<string, unknown> = {},
  ): void {
    const event: FactoryEvent = {
      type,
      project,
      data,
      at: new Date().toISOString(),
    };
    this.recent.push(event);
    if (this.recent.length > KEEP) this.recent.shift();
    for (const listener of this.listeners) listener(event);
  }

  subscribe(listener: (event: FactoryEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  latest(limit: number): FactoryEvent[] {
    return this.recent.slice(-limit);
  }
}
