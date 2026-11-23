import { Logger } from '@nestjs/common';
import { RepositoryRef } from '../../../domain/value-objects/project/RepositoryRef.vo.js';
import { IssueStatus } from '../../../domain/value-objects/issue/IssueStatus.vo.js';
import { ProjectPhase } from '../../../domain/value-objects/project/ProjectPhase.vo.js';
import type { IssueBoardServicePort } from '../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import {
  toIssueView,
  type IssueView,
} from '../issues/ListProjectIssues.use-case.js';

export interface InboxItem extends IssueView {
  readonly project: string;
  readonly url: string;
}

/** Issues que necesitan a una persona, de todos los proyectos. */
export class GetInboxUseCase {
  private readonly logger = new Logger(GetInboxUseCase.name);

  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly issueBoardService: IssueBoardServicePort,
  ) {}

  async execute(): Promise<InboxItem[]> {
    const items: InboxItem[] = [];

    for (const project of await this.projectPersistenceService.findAll()) {
      if (
        project.repository === null ||
        ProjectPhase.from(project.phase).isStopped()
      )
        continue;
      const repo = RepositoryRef.from(
        project.repository.owner,
        project.repository.name,
      );

      try {
        for (const issue of await this.issueBoardService.openIssues(project)) {
          if (IssueStatus.fromLabels(issue.labels)?.needsAttention()) {
            items.push({
              project: project.slug,
              ...toIssueView(issue),
              url: `${repo.webUrl}/issues/${issue.number}`,
            });
          }
        }
      } catch (error: unknown) {
        // Un repo inaccesible no rompe la bandeja.
        this.logger.warn(
          `Bandeja: no se pudo leer ${repo.fullName}: ${String(error)}`,
        );
      }
    }
    return items;
  }
}
