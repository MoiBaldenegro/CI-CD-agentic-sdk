import type { ProjectPrimitives } from '../../../domain/Project.entity.js';
import { DomainValidationError } from '../../../domain/exceptions/DomainValidationError.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import { discoveryIssue } from '../../../domain/services/IssueBacklogProtocol.js';
import type { AgentKind } from '../../../domain/value-objects/agent/AgentKind.vo.js';
import { ProjectName } from '../../../domain/value-objects/project/ProjectName.vo.js';
import { ProjectPhase } from '../../../domain/value-objects/project/ProjectPhase.vo.js';
import type { CreateProjectUseCase } from './CreateProject.use-case.js';

export interface CreateProjectFromIdeaCommand {
  readonly idea: string;
  readonly name: ProjectName | null;
  readonly owner?: string | null;
  readonly visibility: 'private' | 'public';
  readonly agent: AgentKind | null;
}

export interface CreateProjectFromIdeaResult {
  readonly project: ProjectPrimitives;
  readonly issue: number;
}

const MIN_IDEA = 10;
const MAX_IDEA = 20_000;

/**
 * "Quiero un proyecto que haga X": repo nuevo en fase discovery, issue de
 * descubrimiento con la idea y autopilot encendido.
 */
export class CreateProjectFromIdeaUseCase {
  constructor(
    private readonly createProject: CreateProjectUseCase,
    private readonly issueBoardService: IssueBoardServicePort,
  ) {}

  async execute(
    command: CreateProjectFromIdeaCommand,
  ): Promise<CreateProjectFromIdeaResult> {
    const idea = command.idea.trim();
    if (idea.length < MIN_IDEA || idea.length > MAX_IDEA) {
      throw new DomainValidationError(
        'PROJECT_IDEA_INVALID',
        `Idea is required (between ${MIN_IDEA} and ${MAX_IDEA} characters)`,
      );
    }

    const project = await this.createProject.execute({
      name: command.name ?? ProjectName.fromIdea(idea),
      github: true,
      owner: command.owner,
      visibility: command.visibility,
      agent: command.agent,
      phase: ProjectPhase.discovery(),
      autopilot: true,
    });

    if (project.repository === null) {
      throw new DomainValidationError(
        'PROJECT_IDEA_REQUIRES_GITHUB',
        'A project from an idea needs GitHub (FACTORY_GITHUB is false)',
      );
    }

    const issue = await this.issueBoardService.create(
      project,
      discoveryIssue(idea),
    );
    return { project, issue };
  }
}
