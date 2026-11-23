import { ResourceNotFoundError } from '../../../domain/exceptions/ResourceNotFoundError.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import { IssueStatus } from '../../../domain/value-objects/issue/IssueStatus.vo.js';

const MAX_COMMENT = 20_000;

/**
 * Bandeja "te necesitan": la persona responde (comentario opcional) y el
 * issue vuelve a la cola.
 */
export class ResumeIssueUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
  ) {}

  async execute(
    slug: string,
    number: number,
    comment: string | null,
  ): Promise<{ number: number; status: string }> {
    const project = await this.projectPersistenceService.getBySlug(slug);
    const issue = (await this.issueBoardService.openIssues(project, true)).find(
      (open) => open.number === number,
    );
    if (!issue) {
      throw new ResourceNotFoundError(
        'ISSUE_NOT_OPEN',
        `Issue #${number} is not open`,
      );
    }

    const answer = comment?.trim();
    if (answer) {
      await this.issueBoardService.humanComment(
        project,
        number,
        answer.slice(0, MAX_COMMENT),
      );
    }
    await this.issueBoardService.setStatus(project, issue, IssueStatus.ready());
    return { number, status: IssueStatus.ready().value };
  }
}
