import type { ProjectPrimitives } from '../../../domain/Project.entity.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';

export class ListProjectsUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
  ) {}

  execute(): Promise<ProjectPrimitives[]> {
    return this.projectPersistenceService.findAll();
  }
}
