import type { ProjectPrimitives } from '../Project.entity.js';
import { ResourceNotFoundError } from '../exceptions/ResourceNotFoundError.js';
import type { ProjectRepository } from '../outbound/ProjectRepository.port.js';
import type { ProjectPersistenceServicePort } from './contracts/ProjectPersistenceService.port.js';

export class ProjectPersistenceService implements ProjectPersistenceServicePort {
  constructor(private readonly repository: ProjectRepository) {}

  save(project: ProjectPrimitives): Promise<void> {
    return this.repository.save(project);
  }

  async getBySlug(slug: string): Promise<ProjectPrimitives> {
    const project = await this.repository.getBySlug(slug);
    if (project === null) {
      throw new ResourceNotFoundError(
        'PROJECT_NOT_FOUND',
        `Project "${slug}" was not found`,
      );
    }
    return project;
  }

  existsBySlug(slug: string): Promise<boolean> {
    return this.repository.existsBySlug(slug);
  }

  findAll(): Promise<ProjectPrimitives[]> {
    return this.repository.findAll();
  }

  findWithAutopilot(): Promise<ProjectPrimitives[]> {
    return this.repository.findWithAutopilot();
  }
}
