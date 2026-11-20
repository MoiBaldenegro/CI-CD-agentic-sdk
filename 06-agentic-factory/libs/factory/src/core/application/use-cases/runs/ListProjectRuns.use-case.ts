import type { RunPrimitives } from '../../../domain/Run.entity.js';
import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';

const RECENT_RUNS = 50;

export class ListProjectRunsUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly runRepository: RunRepository,
  ) {}

  async execute(slug: string): Promise<RunPrimitives[]> {
    const project = await this.projectPersistenceService.getBySlug(slug);
    return this.runRepository.findByProject(project.id, RECENT_RUNS);
  }
}
