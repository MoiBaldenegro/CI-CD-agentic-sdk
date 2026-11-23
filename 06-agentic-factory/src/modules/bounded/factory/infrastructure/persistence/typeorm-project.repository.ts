import { Injectable } from '@nestjs/common';
import type { ProjectPrimitives, ProjectRepository } from 'lib/factory';
import { currentManager } from 'lib/persistence';
import { DataSource } from 'typeorm';
import { ProjectOrmEntity } from './project.orm-entity';

@Injectable()
export class TypeOrmProjectRepository implements ProjectRepository {
  constructor(private readonly dataSource: DataSource) {}

  async save(project: ProjectPrimitives): Promise<void> {
    await this.repository().save(this.toOrm(project));
  }

  async getBySlug(slug: string): Promise<ProjectPrimitives | null> {
    const entity = await this.repository().findOne({ where: { slug } });
    return entity ? this.toPrimitives(entity) : null;
  }

  existsBySlug(slug: string): Promise<boolean> {
    return this.repository().exists({ where: { slug } });
  }

  async findAll(): Promise<ProjectPrimitives[]> {
    const entities = await this.repository().find({
      order: { createdAt: 'DESC' },
    });
    return entities.map((entity) => this.toPrimitives(entity));
  }

  async findWithAutopilot(): Promise<ProjectPrimitives[]> {
    const entities = await this.repository().find({
      where: { autopilot: true },
      order: { createdAt: 'ASC' },
    });
    return entities.map((entity) => this.toPrimitives(entity));
  }

  private repository() {
    return currentManager(this.dataSource).getRepository(ProjectOrmEntity);
  }

  private toOrm(project: ProjectPrimitives): ProjectOrmEntity {
    const repo = project.repository;
    return {
      id: project.id,
      slug: project.slug,
      name: project.name,
      directory: project.directory,
      repoOwner: repo?.owner ?? null,
      repoName: repo?.name ?? null,
      repoUrl: repo
        ? `https://github.com/${repo.owner}/${repo.name}.git`
        : null,
      baseBranch: repo?.baseBranch ?? 'main',
      autopilot: project.autopilot,
      agent: project.agent,
      phase: project.phase,
      pausedReason: project.pausedReason,
      createdAt: new Date(project.createdAt),
    };
  }

  private toPrimitives(entity: ProjectOrmEntity): ProjectPrimitives {
    return {
      id: entity.id,
      slug: entity.slug,
      name: entity.name,
      directory: entity.directory,
      repository:
        entity.repoOwner && entity.repoName
          ? {
              owner: entity.repoOwner,
              name: entity.repoName,
              baseBranch: entity.baseBranch,
            }
          : null,
      autopilot: entity.autopilot,
      agent: entity.agent,
      phase: entity.phase,
      pausedReason: entity.pausedReason,
      createdAt: entity.createdAt.toISOString(),
    };
  }
}
