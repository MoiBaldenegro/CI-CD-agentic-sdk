import type { ProjectPrimitives } from '../../../domain/Project.entity.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';

export class GetProjectUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
  ) {}

  execute(slug: string): Promise<ProjectPrimitives> {
    return this.projectPersistenceService.getBySlug(slug);
  }
}
