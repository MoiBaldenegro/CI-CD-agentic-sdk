import { DomainValidationError } from '../../../domain/exceptions/DomainValidationError.js';
import type { IssueType } from '../../../domain/services/IssueAgentProtocol.js';
import { readyIssueLabels } from '../../../domain/services/IssueBacklogProtocol.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type { IssuePriority } from '../../../domain/value-objects/issue/IssuePriority.vo.js';

export interface CreateProjectIssueCommand {
  readonly title: string;
  readonly body: string;
  readonly type: IssueType;
  readonly priority: IssuePriority;
}

const MAX_TITLE = 200;
const MAX_BODY = 20_000;

/** Issue listo para la fábrica, abierto desde el dashboard. */
export class CreateProjectIssueUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
  ) {}

  async execute(
    slug: string,
    command: CreateProjectIssueCommand,
  ): Promise<{ number: number }> {
    const title = command.title.trim();
    if (title.length === 0 || title.length > MAX_TITLE) {
      throw new DomainValidationError(
        'ISSUE_TITLE_INVALID',
        `Issue title is required (max ${MAX_TITLE} characters)`,
      );
    }

    const project = await this.projectPersistenceService.getBySlug(slug);
    const number = await this.issueBoardService.create(project, {
      title,
      body: command.body.slice(0, MAX_BODY),
      labels: readyIssueLabels(command.type, command.priority),
    });
    return { number };
  }
}
