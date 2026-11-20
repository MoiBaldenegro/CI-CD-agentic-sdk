import {
  Project,
  type ProjectPrimitives,
  type ProjectSettingsChange,
} from '../../../domain/Project.entity.js';
import type { FactoryEventPublisher } from '../../../domain/outbound/FactoryEventPublisher.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';

/** Cambio de autopilot, agente o fase pedido por una persona. */
export class UpdateProjectUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly events: FactoryEventPublisher,
  ) {}

  async execute(slug: string, change: ProjectSettingsChange): Promise<ProjectPrimitives> {
    const current = await this.projectPersistenceService.getBySlug(slug);
    const updated = Project.fromPrimitives(current).changeSettings(change);

    await this.projectPersistenceService.save(updated);
    this.events.emit('project.updated', slug, {
      phase: updated.phase,
      autopilot: updated.autopilot,
      agent: updated.agent,
    });
    return updated;
  }
}
