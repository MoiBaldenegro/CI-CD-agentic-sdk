import { Injectable } from '@nestjs/common';
import type { ProjectPrimitives, ProjectRepository } from 'lib/factory';

@Injectable()
export class InMemoryProjectRepository implements ProjectRepository {
  private readonly projects = new Map<string, ProjectPrimitives>();

  async save(project: ProjectPrimitives): Promise<void> {
    this.projects.set(project.id, structuredClone(project));
  }

  async getBySlug(slug: string): Promise<ProjectPrimitives | null> {
    const project = [...this.projects.values()].find((p) => p.slug === slug);
    return project ? structuredClone(project) : null;
  }

  async existsBySlug(slug: string): Promise<boolean> {
    return (await this.getBySlug(slug)) !== null;
  }

  async findAll(): Promise<ProjectPrimitives[]> {
    return [...this.projects.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((project) => structuredClone(project));
  }

  async findWithAutopilot(): Promise<ProjectPrimitives[]> {
    return [...this.projects.values()]
      .filter((project) => project.autopilot)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((project) => structuredClone(project));
  }
}
