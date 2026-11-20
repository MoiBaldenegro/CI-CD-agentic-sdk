import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { ValueObject } from '../ValueObject.js';

export const AGENT_KIND = {
  CLAUDE_CODE: 'claude-code',
  OPENCODE: 'opencode',
} as const;

export type AgentKindValue = (typeof AGENT_KIND)[keyof typeof AGENT_KIND];

interface AgentKindProps extends Record<string, unknown> {
  readonly value: AgentKindValue;
}

/** CLI de agente con suscripción que ejecuta una sesión. */
export class AgentKind extends ValueObject<AgentKindProps> {
  private constructor(value: AgentKindValue) {
    super({ value });
  }

  static from(value: unknown): AgentKind {
    if (!AgentKind.isValid(value)) {
      throw new DomainValidationError(
        'AGENT_KIND_INVALID',
        `Agent must be one of: ${Object.values(AGENT_KIND).join(', ')}`,
        { value },
      );
    }
    return new AgentKind(value);
  }

  /** null/undefined = el agente por defecto de la fábrica. */
  static optional(value: unknown): AgentKind | null {
    return value === null || value === undefined ? null : AgentKind.from(value);
  }

  static isValid(value: unknown): value is AgentKindValue {
    return Object.values(AGENT_KIND).some((kind) => kind === value);
  }

  get value(): AgentKindValue {
    return this.props.value;
  }

  /** La ventana de 5 h de la suscripción de Claude solo frena a Claude Code. */
  usesClaudeSubscription(): boolean {
    return this.props.value === AGENT_KIND.CLAUDE_CODE;
  }

  override toString(): string {
    return this.props.value;
  }
}
