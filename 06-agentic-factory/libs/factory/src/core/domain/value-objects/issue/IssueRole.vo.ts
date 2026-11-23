import { ValueObject } from '../ValueObject.js';

/** Rol del agente que trabaja un issue (etiqueta role:*; sin etiqueta = constructor). */
export const ISSUE_ROLE = {
  CONSTRUCTOR: 'constructor',
  DISCOVERY: 'discovery',
  PLANNER: 'planner',
} as const;

export type IssueRoleValue = (typeof ISSUE_ROLE)[keyof typeof ISSUE_ROLE];

const ROLE_LABEL_PREFIX = 'role:';
const MAX_FOLLOW_UPS: Record<IssueRoleValue, number> = {
  constructor: 3,
  discovery: 1,
  planner: 10,
};

interface IssueRoleProps extends Record<string, unknown> {
  readonly value: IssueRoleValue;
}

export class IssueRole extends ValueObject<IssueRoleProps> {
  private constructor(value: IssueRoleValue) {
    super({ value });
  }

  static fromLabels(labels: readonly string[]): IssueRole {
    if (labels.includes(`${ROLE_LABEL_PREFIX}${ISSUE_ROLE.DISCOVERY}`)) {
      return new IssueRole(ISSUE_ROLE.DISCOVERY);
    }
    if (labels.includes(`${ROLE_LABEL_PREFIX}${ISSUE_ROLE.PLANNER}`)) {
      return new IssueRole(ISSUE_ROLE.PLANNER);
    }
    return new IssueRole(ISSUE_ROLE.CONSTRUCTOR);
  }

  /** Rol propuesto por un agente (desconocido = constructor). */
  static fromProposal(value: unknown): IssueRole {
    return new IssueRole(
      value === ISSUE_ROLE.PLANNER
        ? ISSUE_ROLE.PLANNER
        : ISSUE_ROLE.CONSTRUCTOR,
    );
  }

  static constructorRole(): IssueRole {
    return new IssueRole(ISSUE_ROLE.CONSTRUCTOR);
  }

  static discovery(): IssueRole {
    return new IssueRole(ISSUE_ROLE.DISCOVERY);
  }

  static planner(): IssueRole {
    return new IssueRole(ISSUE_ROLE.PLANNER);
  }

  get value(): IssueRoleValue {
    return this.props.value;
  }

  /** Etiqueta del rol (el constructor no lleva etiqueta). */
  get label(): string | null {
    return this.props.value === ISSUE_ROLE.CONSTRUCTOR
      ? null
      : `${ROLE_LABEL_PREFIX}${this.props.value}`;
  }

  /** Cuántos issues siguientes puede proponer al terminar. */
  get maxFollowUps(): number {
    return MAX_FOLLOW_UPS[this.props.value];
  }

  isDiscovery(): boolean {
    return this.props.value === ISSUE_ROLE.DISCOVERY;
  }

  isPlanner(): boolean {
    return this.props.value === ISSUE_ROLE.PLANNER;
  }

  override toString(): string {
    return this.props.value;
  }
}
