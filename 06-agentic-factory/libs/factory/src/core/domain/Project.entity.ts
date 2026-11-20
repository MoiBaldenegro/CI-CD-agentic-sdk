import { randomUUID } from 'node:crypto';
import { DomainValidationError } from './exceptions/DomainValidationError.js';
import { AgentKind } from './value-objects/agent/AgentKind.vo.js';
import { ProjectName } from './value-objects/project/ProjectName.vo.js';
import { ProjectPhase } from './value-objects/project/ProjectPhase.vo.js';
import { ProjectSlug } from './value-objects/project/ProjectSlug.vo.js';
import { RepositoryRef } from './value-objects/project/RepositoryRef.vo.js';

export interface ProjectProps {
  id: string;
  slug: ProjectSlug;
  name: ProjectName;
  /** Ruta relativa a work-directory. */
  directory: string;
  /** null = proyecto solo local. */
  repository: RepositoryRef | null;
  /** El orquestador toma issues factory:ready de este proyecto. */
  autopilot: boolean;
  /** null = el agente por defecto de la fábrica. */
  agent: AgentKind | null;
  phase: ProjectPhase;
  /** Por qué la fábrica pausó sola el autopilot. */
  pausedReason: string | null;
  createdAt: Date;
}

export interface CreateProjectProps {
  readonly name: ProjectName;
  readonly repository: RepositoryRef | null;
  readonly agent?: AgentKind | null;
  readonly phase?: ProjectPhase;
  readonly autopilot?: boolean;
  readonly createdAt?: Date;
}

export interface ProjectPrimitives {
  id: string;
  slug: string;
  name: string;
  directory: string;
  repository: { owner: string; name: string; baseBranch: string } | null;
  autopilot: boolean;
  agent: string | null;
  phase: string;
  pausedReason: string | null;
  createdAt: string;
}

export interface ProjectSettingsChange {
  readonly autopilot?: boolean;
  readonly agent?: AgentKind | null;
  readonly phase?: ProjectPhase;
}

export class Project {
  private readonly props: ProjectProps;

  private constructor(props: ProjectProps) {
    this.props = { ...props };
  }

  static create(props: CreateProjectProps): ProjectPrimitives {
    const slug = ProjectSlug.fromName(props.name.value);
    const autopilot = props.autopilot ?? false;

    if (autopilot && props.repository === null) {
      throw autopilotWithoutRepository();
    }

    return new Project({
      id: randomUUID(),
      slug,
      name: props.name,
      directory: slug.value,
      repository: props.repository,
      autopilot,
      agent: props.agent ?? null,
      phase: props.phase ?? ProjectPhase.building(),
      pausedReason: null,
      createdAt: props.createdAt ?? new Date(),
    }).toPrimitives();
  }

  static fromPrimitives(primitives: ProjectPrimitives): Project {
    return new Project({
      id: primitives.id,
      slug: ProjectSlug.from(primitives.slug),
      name: ProjectName.from(primitives.name),
      directory: primitives.directory,
      repository:
        primitives.repository === null
          ? null
          : RepositoryRef.from(
              primitives.repository.owner,
              primitives.repository.name,
              primitives.repository.baseBranch,
            ),
      autopilot: primitives.autopilot,
      agent: AgentKind.optional(primitives.agent),
      phase: ProjectPhase.from(primitives.phase),
      pausedReason: primitives.pausedReason,
      createdAt: new Date(primitives.createdAt),
    });
  }

  /**
   * Cambio pedido por una persona. Detener apaga el autopilot; reactivar
   * una fase lo enciende de nuevo (si hay repo). Cualquier cambio limpia
   * la pausa automática.
   */
  changeSettings(change: ProjectSettingsChange): ProjectPrimitives {
    if (change.phase !== undefined) {
      this.props.phase = change.phase;

      if (change.phase.isStopped()) {
        this.props.autopilot = false;
      } else if (
        change.autopilot === undefined &&
        this.props.repository !== null
      ) {
        this.props.autopilot = true;
      }
    }

    if (change.autopilot !== undefined) {
      if (change.autopilot && this.props.repository === null) {
        throw autopilotWithoutRepository();
      }
      if (change.autopilot && this.props.phase.isStopped()) {
        throw new DomainValidationError(
          'PROJECT_STOPPED',
          'The project is stopped: reactivate it by changing its phase',
          { slug: this.props.slug.value },
        );
      }
      this.props.autopilot = change.autopilot;
    }

    if (change.autopilot === true || change.phase !== undefined) {
      this.props.pausedReason = null;
    }

    if (change.agent !== undefined) {
      this.props.agent = change.agent;
    }

    return this.toPrimitives();
  }

  /** La fábrica avanza el ciclo de vida (discovery → planning → building → maintenance). */
  advanceTo(phase: ProjectPhase): ProjectPrimitives {
    this.props.phase.assertCanAdvanceTo(phase);
    this.props.phase = phase;
    return this.toPrimitives();
  }

  /** La fábrica apaga el autopilot y deja el motivo para el humano. */
  pauseAutopilot(reason: string): ProjectPrimitives {
    this.props.autopilot = false;
    this.props.pausedReason = reason;
    return this.toPrimitives();
  }

  toPrimitives(): ProjectPrimitives {
    const { props } = this;

    return {
      id: props.id,
      slug: props.slug.value,
      name: props.name.value,
      directory: props.directory,
      repository:
        props.repository === null
          ? null
          : {
              owner: props.repository.owner,
              name: props.repository.name,
              baseBranch: props.repository.baseBranch,
            },
      autopilot: props.autopilot,
      agent: props.agent?.value ?? null,
      phase: props.phase.value,
      pausedReason: props.pausedReason,
      createdAt: props.createdAt.toISOString(),
    };
  }
}

/** Repo de un proyecto ya persistido (falla si es solo local). */
export function requireRepository(project: ProjectPrimitives): RepositoryRef {
  if (project.repository === null) {
    throw new DomainValidationError(
      'PROJECT_WITHOUT_REPOSITORY',
      `Project "${project.slug}" has no GitHub repository`,
      { slug: project.slug },
    );
  }
  return RepositoryRef.from(
    project.repository.owner,
    project.repository.name,
    project.repository.baseBranch,
  );
}

function autopilotWithoutRepository(): DomainValidationError {
  return new DomainValidationError(
    'AUTOPILOT_REQUIRES_REPOSITORY',
    'Autopilot needs a project with a GitHub repository',
  );
}
