import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { InvalidStateTransitionError } from '../../exceptions/InvalidStateTransitionError.js';
import { ValueObject } from '../ValueObject.js';

export const RUN_STATUS = {
  RUNNING: 'running',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  INTERRUPTED: 'interrupted',
} as const;

export type RunStatusValue = (typeof RUN_STATUS)[keyof typeof RUN_STATUS];

const TRANSITIONS: Record<RunStatusValue, readonly RunStatusValue[]> = {
  running: ['succeeded', 'failed', 'interrupted'],
  succeeded: [],
  failed: [],
  interrupted: [],
};

interface RunStatusProps extends Record<string, unknown> {
  readonly value: RunStatusValue;
}

export class RunStatus extends ValueObject<RunStatusProps> {
  private constructor(value: RunStatusValue) {
    super({ value });
  }

  static from(value: string): RunStatus {
    if (!Object.values(RUN_STATUS).some((status) => status === value)) {
      throw new DomainValidationError(
        'RUN_STATUS_INVALID',
        `Run status must be one of: ${Object.values(RUN_STATUS).join(', ')}`,
        { value },
      );
    }
    return new RunStatus(value as RunStatusValue);
  }

  static running(): RunStatus {
    return new RunStatus(RUN_STATUS.RUNNING);
  }

  static succeeded(): RunStatus {
    return new RunStatus(RUN_STATUS.SUCCEEDED);
  }

  static failed(): RunStatus {
    return new RunStatus(RUN_STATUS.FAILED);
  }

  static interrupted(): RunStatus {
    return new RunStatus(RUN_STATUS.INTERRUPTED);
  }

  get value(): RunStatusValue {
    return this.props.value;
  }

  isRunning(): boolean {
    return this.props.value === RUN_STATUS.RUNNING;
  }

  assertTransitionTo(next: RunStatus): void {
    if (!TRANSITIONS[this.props.value].includes(next.props.value)) {
      throw new InvalidStateTransitionError(
        'run status',
        this.props.value,
        next.props.value,
      );
    }
  }

  override toString(): string {
    return this.props.value;
  }
}
