import type { ProjectPrimitives } from '../../Project.entity.js';

export interface ProjectPersistenceServicePort {
  save(project: ProjectPrimitives): Promise<void>;
  /** Falla con ResourceNotFoundError si no existe. */
  getBySlug(slug: string): Promise<ProjectPrimitives>;
  existsBySlug(slug: string): Promise<boolean>;
  findAll(): Promise<ProjectPrimitives[]>;
  findWithAutopilot(): Promise<ProjectPrimitives[]>;
}
