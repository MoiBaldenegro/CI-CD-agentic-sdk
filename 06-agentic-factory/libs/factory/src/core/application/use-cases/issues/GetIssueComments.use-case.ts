import type { IssueCommentPrimitives } from '../../../domain/Issue.entity.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';

export class GetIssueCommentsUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
  ) {}

  async execute(
    slug: string,
    number: number,
  ): Promise<IssueCommentPrimitives[]> {
    const project = await this.projectPersistenceService.getBySlug(slug);
    return this.issueBoardService.comments(project, number);
  }
}
