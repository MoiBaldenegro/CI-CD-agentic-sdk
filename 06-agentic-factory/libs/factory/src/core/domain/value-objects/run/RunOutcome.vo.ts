import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { ValueObject } from '../ValueObject.js';

/** Cómo terminó una corrida de issue, según el orquestador. */
export const RUN_OUTCOME = {
  DONE: 'done',
  NEEDS_HUMAN: 'needs-human',
  BLOCKED: 'blocked',
  FAILED: 'failed',
  NO_RESULT: 'no-result',
  TESTS_FAILED: 'tests-failed',
  FOREIGN_AUTHOR: 'foreign-author',
  SECRETS: 'secrets',
  /** El agente no respondió (proveedor caído o sin cuota). No cuenta como intento. */
  AGENT_UNAVAILABLE: 'agent-unavailable',
} as const;

export type RunOutcomeValue = (typeof RUN_OUTCOME)[keyof typeof RUN_OUTCOME];

/** Fallos que se reintentan antes de pedir ayuda humana. */
const RECOVERABLE: readonly RunOutcomeValue[] = [
  RUN_OUTCOME.FAILED,
  RUN_OUTCOME.NO_RESULT,
  RUN_OUTCOME.TESTS_FAILED,
];

interface RunOutcomeProps extends Record<string, unknown> {
  readonly value: RunOutcomeValue;
}

export class RunOutcome extends ValueObject<RunOutcomeProps> {
  private constructor(value: RunOutcomeValue) {
    super({ value });
  }

  static from(value: string): RunOutcome {
    if (!Object.values(RUN_OUTCOME).some((outcome) => outcome === value)) {
      throw new DomainValidationError(
        'RUN_OUTCOME_INVALID',
        `Run outcome must be one of: ${Object.values(RUN_OUTCOME).join(', ')}`,
        { value },
      );
    }
    return new RunOutcome(value as RunOutcomeValue);
  }

  static of(value: RunOutcomeValue): RunOutcome {
    return new RunOutcome(value);
  }

  static isRecoverableFailure(value: string | null): boolean {
    return value !== null && RECOVERABLE.some((outcome) => outcome === value);
  }

  get value(): RunOutcomeValue {
    return this.props.value;
  }

  override toString(): string {
    return this.props.value;
  }
}
