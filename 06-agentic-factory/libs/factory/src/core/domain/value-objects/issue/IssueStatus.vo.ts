import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { ValueObject } from '../ValueObject.js';

/** Estado de un issue en GitHub: una etiqueta factory:* a la vez. */
export const ISSUE_STATUS = {
  READY: 'ready',
  IN_PROGRESS: 'in-progress',
  NEEDS_HUMAN: 'needs-human',
  REVIEW: 'review',
  BLOCKED: 'blocked',
} as const;

export type IssueStatusValue = (typeof ISSUE_STATUS)[keyof typeof ISSUE_STATUS];

export const ISSUE_STATUS_LABEL_PREFIX = 'factory:';
/** Excluye el issue del trabajo de la fábrica. */
export const IGNORE_LABEL = 'factory:ignore';

interface IssueStatusProps extends Record<string, unknown> {
  readonly value: IssueStatusValue;
}

export class IssueStatus extends ValueObject<IssueStatusProps> {
  private constructor(value: IssueStatusValue) {
    super({ value });
  }

  static from(value: string): IssueStatus {
    if (!isIssueStatusValue(value)) {
      throw new DomainValidationError(
        'ISSUE_STATUS_INVALID',
        `Issue status must be one of: ${Object.values(ISSUE_STATUS).join(', ')}`,
        { value },
      );
    }
    return new IssueStatus(value);
  }

  /** Estado según las etiquetas (null = sin estado de la fábrica). */
  static fromLabels(labels: readonly string[]): IssueStatus | null {
    const value = Object.values(ISSUE_STATUS).find((status) =>
      labels.includes(`${ISSUE_STATUS_LABEL_PREFIX}${status}`),
    );
    return value ? new IssueStatus(value) : null;
  }

  static ready(): IssueStatus {
    return new IssueStatus(ISSUE_STATUS.READY);
  }

  static inProgress(): IssueStatus {
    return new IssueStatus(ISSUE_STATUS.IN_PROGRESS);
  }

  static needsHuman(): IssueStatus {
    return new IssueStatus(ISSUE_STATUS.NEEDS_HUMAN);
  }

  static review(): IssueStatus {
    return new IssueStatus(ISSUE_STATUS.REVIEW);
  }

  static blocked(): IssueStatus {
    return new IssueStatus(ISSUE_STATUS.BLOCKED);
  }

  get value(): IssueStatusValue {
    return this.props.value;
  }

  get label(): string {
    return `${ISSUE_STATUS_LABEL_PREFIX}${this.props.value}`;
  }

  /** Requiere a una persona (bandeja del dashboard). */
  needsAttention(): boolean {
    return (
      this.props.value === ISSUE_STATUS.NEEDS_HUMAN ||
      this.props.value === ISSUE_STATUS.REVIEW ||
      this.props.value === ISSUE_STATUS.BLOCKED
    );
  }

  override toString(): string {
    return this.props.value;
  }
}

function isIssueStatusValue(value: string): value is IssueStatusValue {
  return Object.values(ISSUE_STATUS).some((status) => status === value);
}
