import { Logger } from '@nestjs/common';
import {
  Project,
  type ProjectPrimitives,
} from '../../../domain/Project.entity.js';
import { DomainValidationError } from '../../../domain/exceptions/DomainValidationError.js';
import { ResourceConflictError } from '../../../domain/exceptions/ResourceConflictError.js';
import type { FactoryEventPublisher } from '../../../domain/outbound/FactoryEventPublisher.port.js';
import type { ProjectWorkspace } from '../../../domain/outbound/ProjectWorkspace.port.js';
import type { RepositoryHost } from '../../../domain/outbound/RepositoryHost.port.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type { AgentKind } from '../../../domain/value-objects/agent/AgentKind.vo.js';
import type { ProjectName } from '../../../domain/value-objects/project/ProjectName.vo.js';
import { ProjectPhase } from '../../../domain/value-objects/project/ProjectPhase.vo.js';
import { ProjectSlug } from '../../../domain/value-objects/project/ProjectSlug.vo.js';
import { RepositoryRef } from '../../../domain/value-objects/project/RepositoryRef.vo.js';
import type { FactorySettings } from '../../FactorySettings.js';

export interface CreateProjectCommand {
  readonly name: ProjectName;
  /** false = proyecto solo local. */
  readonly github: boolean;
  readonly owner?: string | null;
  /** Nombre del repo (por defecto, el slug). Si ya existe, se adopta. */
  readonly repo?: string | null;
  readonly visibility: 'private' | 'public';
  readonly agent: AgentKind | null;
  /** Por defecto building, o la fase de .factory/project.yml si el repo ya la tiene. */
  readonly phase?: ProjectPhase;
  readonly autopilot?: boolean;
}

const BASE_BRANCH = 'main';

export class CreateProjectUseCase {
  private readonly logger = new Logger(CreateProjectUseCase.name);

  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
    private readonly repositories: RepositoryHost,
    private readonly workspace: ProjectWorkspace,
    private readonly events: FactoryEventPublisher,
    private readonly settings: FactorySettings,
  ) {}

  async execute(command: CreateProjectCommand): Promise<ProjectPrimitives> {
    const slug = ProjectSlug.fromName(command.name.value).value;

    if (await this.projectPersistenceService.existsBySlug(slug)) {
      throw new ResourceConflictError(
        'PROJECT_EXISTS',
        `Project "${slug}" already exists`,
      );
    }
    if (!(await this.workspace.isEmpty(slug))) {
      throw new ResourceConflictError(
        'PROJECT_DIRECTORY_NOT_EMPTY',
        `work-directory/${slug} already exists and is not empty`,
      );
    }

    const project =
      command.github && this.settings.githubEnabled
        ? await this.createOnGitHub(command, slug)
        : await this.createLocal(command);

    await this.projectPersistenceService.save(project);
    if (project.repository) {
      await this.issueBoardService.ensureLabels(project);
    }

    this.logger.log(
      `Proyecto ${project.slug} creado (${project.repository ? `${project.repository.owner}/${project.repository.name}` : 'local'}, fase ${project.phase})`,
    );
    this.events.emit('project.created', project.slug, {
      phase: project.phase,
      repo: project.repository
        ? `${project.repository.owner}/${project.repository.name}`
        : null,
    });
    return project;
  }

  private async createLocal(
    command: CreateProjectCommand,
  ): Promise<ProjectPrimitives> {
    const project = Project.create({
      name: command.name,
      repository: null,
      agent: command.agent,
      phase: command.phase,
    });
    await this.workspace.prepare(project.directory, project);
    return project;
  }

  private async createOnGitHub(
    command: CreateProjectCommand,
    slug: string,
  ): Promise<ProjectPrimitives> {
    const owner = command.owner || (await this.repositories.defaultOwner());
    if (!owner) {
      throw new DomainValidationError(
        'REPOSITORY_OWNER_UNKNOWN',
        'Could not determine the repository owner: set owner or GITHUB_OWNER',
      );
    }
    const repository = RepositoryRef.from(
      owner,
      command.repo || slug,
      BASE_BRANCH,
    );
    const { created } = await this.repositories.ensureRepository(repository, {
      visibility: command.visibility,
      description: `${command.name.value} · Agentic Factory`,
    });

    const directory = this.workspace.resolve(slug);
    await this.repositories.sync(directory, repository);
    const startSha = await this.repositories.headSha(directory);

    // Repo existente con estado de la fábrica: se respeta su fase.
    const existingPhase = await this.workspace.readPhase(slug);
    const phase =
      command.phase ??
      (existingPhase && ProjectPhase.isValid(existingPhase)
        ? ProjectPhase.from(existingPhase)
        : ProjectPhase.building());

    const project = Project.create({
      name: command.name,
      repository,
      agent: command.agent,
      phase,
      autopilot: command.autopilot,
    });

    await this.workspace.prepare(project.directory, project);
    await this.repositories.publish(
      directory,
      repository,
      'chore: inicializa la fábrica',
      startSha,
    );
    this.logger.log(
      `Repo ${repository.fullName} ${created ? 'creado' : 'adoptado'}`,
    );
    return project;
  }
}
