import type { ProjectPrimitives } from '../../../domain/Project.entity.js';
import type { RunPrimitives } from '../../../domain/Run.entity.js';
import type {
  FactoryEvent,
  FactoryEventPublisher,
} from '../../../domain/outbound/FactoryEventPublisher.port.js';
import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type { FactorySettings, OrchestratorSettings } from '../../FactorySettings.js';
import type { GetRateLimitPauseUseCase } from './GetRateLimitPause.use-case.js';

export interface FactoryState {
  readonly projects: ProjectPrimitives[];
  readonly activeRuns: RunPrimitives[];
  readonly pause: string | null;
  readonly config: OrchestratorSettings;
  readonly recentEvents: FactoryEvent[];
}

const RECENT_EVENTS = 50;

/** Vista global para el dashboard. */
export class GetFactoryStateUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly runRepository: RunRepository,
    private readonly getRateLimitPause: GetRateLimitPauseUseCase,
    private readonly events: FactoryEventPublisher,
    private readonly settings: FactorySettings,
  ) {}

  async execute(): Promise<FactoryState> {
    const [projects, activeRuns, pause] = await Promise.all([
      this.projectPersistenceService.findAll(),
      this.runRepository.findRunning(),
      this.getRateLimitPause.execute(),
    ]);
    return {
      projects,
      activeRuns,
      pause,
      config: this.settings.orchestrator,
      recentEvents: this.events.latest(RECENT_EVENTS),
    };
  }
}
