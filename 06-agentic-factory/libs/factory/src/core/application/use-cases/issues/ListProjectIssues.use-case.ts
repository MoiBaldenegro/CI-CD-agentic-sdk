import type { IssuePrimitives } from '../../../domain/Issue.entity.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import { IssueStatus } from '../../../domain/value-objects/issue/IssueStatus.vo.js';

export interface IssueView extends IssuePrimitives {
  /** Estado de la fábrica (null = sin etiqueta factory:*). */
  readonly status: string | null;
}

export function toIssueView(issue: IssuePrimitives): IssueView {
  return {
    ...issue,
    status: IssueStatus.fromLabels(issue.labels)?.value ?? null,
  };
}

export class ListProjectIssuesUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
  ) {}

  async execute(slug: string, fresh = false): Promise<IssueView[]> {
    const project = await this.projectPersistenceService.getBySlug(slug);
    return (await this.issueBoardService.openIssues(project, fresh)).map(
      toIssueView,
    );
  }
}
