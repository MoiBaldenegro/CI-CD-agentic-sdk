import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { ValueObject } from '../ValueObject.js';

const NAME = /^[A-Z_][A-Z0-9_]{0,99}$/;
const MAX_VALUE_LENGTH = 10_000;

interface SecretNameProps extends Record<string, unknown> {
  readonly value: string;
}

/** Variable del .env del proyecto (MAYUSCULAS_CON_GUIONES). */
export class SecretName extends ValueObject<SecretNameProps> {
  private constructor(value: string) {
    super({ value });
  }

  static from(value: unknown): SecretName {
    if (typeof value !== 'string' || !NAME.test(value)) {
      throw new DomainValidationError(
        'SECRET_NAME_INVALID',
        'Secret name must be UPPER_SNAKE_CASE (A-Z, 0-9, _)',
        { value },
      );
    }
    return new SecretName(value);
  }

  /** Valor de una línea; null = borrar. */
  static assertValue(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (
      typeof value !== 'string' ||
      value.length > MAX_VALUE_LENGTH ||
      /[\r\n]/.test(value)
    ) {
      throw new DomainValidationError(
        'SECRET_VALUE_INVALID',
        'Secret value must be a single line of text (or null to delete)',
      );
    }
    return value;
  }

  get value(): string {
    return this.props.value;
  }

  override toString(): string {
    return this.props.value;
  }
}
