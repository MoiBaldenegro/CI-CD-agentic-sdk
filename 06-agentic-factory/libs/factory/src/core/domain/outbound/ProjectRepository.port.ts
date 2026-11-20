import type { ProjectPrimitives } from '../Project.entity.js';

export interface ProjectRepository {
  save(project: ProjectPrimitives): Promise<void>;
  getBySlug(slug: string): Promise<ProjectPrimitives | null>;
  existsBySlug(slug: string): Promise<boolean>;
  /** Más reciente primero. */
  findAll(): Promise<ProjectPrimitives[]>;
  /** Proyectos con autopilot encendido (más antiguo primero). */
  findWithAutopilot(): Promise<ProjectPrimitives[]>;
}
