import { ResourceNotFoundError } from '../../../domain/exceptions/ResourceNotFoundError.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';

const MAX_COMMENT = 20_000;

/**
 * Bandeja "te necesitan": la persona decide que el issue no se hace (o no por
 * ahora). Deja su comentario opcional y lo cierra; la fábrica no lo retoma.
 */
export class CloseIssueUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
  ) {}

  async execute(
    slug: string,
    number: number,
    comment: string | null,
  ): Promise<{ number: number; status: 'closed' }> {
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

    const reason = comment?.trim();
    if (reason) {
      await this.issueBoardService.humanComment(
        project,
        number,
        reason.slice(0, MAX_COMMENT),
      );
    }
    await this.issueBoardService.close(project, issue, []);
    return { number, status: 'closed' };
  }
}
