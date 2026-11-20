import { ValueObject } from '../ValueObject.js';

export const ISSUE_PRIORITY = {
  P0: 'p0',
  P1: 'p1',
  P2: 'p2',
  P3: 'p3',
} as const;

export type IssuePriorityValue =
  (typeof ISSUE_PRIORITY)[keyof typeof ISSUE_PRIORITY];

const ORDER: readonly IssuePriorityValue[] = ['p0', 'p1', 'p2', 'p3'];
const PRIORITY_LABEL_PREFIX = 'priority:';

interface IssuePriorityProps extends Record<string, unknown> {
  readonly value: IssuePriorityValue;
}

export class IssuePriority extends ValueObject<IssuePriorityProps> {
  private constructor(value: IssuePriorityValue) {
    super({ value });
  }

  /** Valor desconocido = p2 (media). */
  static from(value: unknown): IssuePriority {
    return new IssuePriority(
      ORDER.find((priority) => priority === value) ?? ISSUE_PRIORITY.P2,
    );
  }

  /** Prioridad según las etiquetas (sin etiqueta = p2). */
  static fromLabels(labels: readonly string[]): IssuePriority {
    return new IssuePriority(
      ORDER.find((priority) =>
        labels.includes(`${PRIORITY_LABEL_PREFIX}${priority}`),
      ) ?? ISSUE_PRIORITY.P2,
    );
  }

  get value(): IssuePriorityValue {
    return this.props.value;
  }

  get label(): string {
    return `${PRIORITY_LABEL_PREFIX}${this.props.value}`;
  }

  /** 0 = más urgente. */
  get rank(): number {
    return ORDER.indexOf(this.props.value);
  }

  isUrgent(): boolean {
    return this.props.value === ISSUE_PRIORITY.P0;
  }

  override toString(): string {
    return this.props.value;
  }
}
