export type FactoryEventType =
  | 'project.created'
  | 'project.updated'
  | 'run.started'
  | 'run.finished'
  | 'issue.updated'
  | 'orchestrator.pause'
  | 'orchestrator.resume';

export interface FactoryEvent {
  readonly type: FactoryEventType;
  readonly project: string | null;
  readonly data: Record<string, unknown>;
  readonly at: string;
}

/** Lo que pasa en la fábrica (alimenta el dashboard en vivo). */
export interface FactoryEventPublisher {
  emit(
    type: FactoryEventType,
    project: string | null,
    data?: Record<string, unknown>,
  ): void;
  subscribe(listener: (event: FactoryEvent) => void): () => void;
  latest(limit: number): FactoryEvent[];
}
