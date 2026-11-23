import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { InvalidStateTransitionError } from '../../exceptions/InvalidStateTransitionError.js';
import { ValueObject } from '../ValueObject.js';

export const PROJECT_PHASE = {
  DISCOVERY: 'discovery',
  PLANNING: 'planning',
  BUILDING: 'building',
  MAINTENANCE: 'maintenance',
  STOPPED: 'stopped',
} as const;

export type ProjectPhaseValue =
  (typeof PROJECT_PHASE)[keyof typeof PROJECT_PHASE];

/**
 * Lo que la fábrica puede avanzar sola: discovery → planning → building →
 * maintenance (el planificador puede declarar listo desde planning).
 * Una persona puede poner cualquier fase (replanear, detener, reactivar).
 */
const AUTOMATIC_TRANSITIONS: Record<
  ProjectPhaseValue,
  readonly ProjectPhaseValue[]
> = {
  discovery: ['planning'],
  planning: ['building', 'maintenance'],
  building: ['maintenance'],
  maintenance: [],
  stopped: [],
};

interface ProjectPhaseProps extends Record<string, unknown> {
  readonly value: ProjectPhaseValue;
}

export class ProjectPhase extends ValueObject<ProjectPhaseProps> {
  private constructor(value: ProjectPhaseValue) {
    super({ value });
  }

  static from(value: unknown): ProjectPhase {
    const normalized =
      typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!isProjectPhaseValue(normalized)) {
      throw new DomainValidationError(
        'PROJECT_PHASE_INVALID',
        `Project phase must be one of: ${Object.values(PROJECT_PHASE).join(', ')}`,
        { value },
      );
    }
    return new ProjectPhase(normalized);
  }

  static isValid(value: unknown): boolean {
    return typeof value === 'string' && isProjectPhaseValue(value);
  }

  static discovery(): ProjectPhase {
    return new ProjectPhase(PROJECT_PHASE.DISCOVERY);
  }

  static planning(): ProjectPhase {
    return new ProjectPhase(PROJECT_PHASE.PLANNING);
  }

  static building(): ProjectPhase {
    return new ProjectPhase(PROJECT_PHASE.BUILDING);
  }

  static maintenance(): ProjectPhase {
    return new ProjectPhase(PROJECT_PHASE.MAINTENANCE);
  }

  static stopped(): ProjectPhase {
    return new ProjectPhase(PROJECT_PHASE.STOPPED);
  }

  get value(): ProjectPhaseValue {
    return this.props.value;
  }

  isStopped(): boolean {
    return this.props.value === PROJECT_PHASE.STOPPED;
  }

  /** Solo en construcción la fábrica despierta sola al planificador. */
  generatesWork(): boolean {
    return this.props.value === PROJECT_PHASE.BUILDING;
  }

  /** En mantenimiento no se abren issues nuevos solos. */
  opensFollowUpIssues(): boolean {
    return this.props.value !== PROJECT_PHASE.MAINTENANCE;
  }

  canAdvanceTo(next: ProjectPhase): boolean {
    return (
      next.props.value === this.props.value ||
      AUTOMATIC_TRANSITIONS[this.props.value].includes(next.props.value)
    );
  }

  assertCanAdvanceTo(next: ProjectPhase): void {
    if (!this.canAdvanceTo(next)) {
      throw new InvalidStateTransitionError(
        'project phase',
        this.props.value,
        next.props.value,
      );
    }
  }

  override toString(): string {
    return this.props.value;
  }
}

function isProjectPhaseValue(value: string): value is ProjectPhaseValue {
  return Object.values(PROJECT_PHASE).some((phase) => phase === value);
}
