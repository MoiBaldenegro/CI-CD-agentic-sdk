import type { ProjectPrimitives } from '../../../domain/Project.entity.js';
import type { RunPrimitives } from '../../../domain/Run.entity.js';
import type {
  FactoryEvent,
  FactoryEventPublisher,
} from '../../../domain/outbound/FactoryEventPublisher.port.js';
import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type {
  FactorySettings,
  OrchestratorSettings,
} from '../../FactorySettings.js';
import type { GetRateLimitPauseUseCase } from './GetRateLimitPause.use-case.js';

/** Tope de corridas en 24 h móviles; `freesAt` = cuándo vuelve a haber hueco si está lleno. */
export interface DailyRunQuota {
  readonly used: number;
  readonly limit: number;
  readonly freesAt: string | null;
}

export interface FactoryState {
  readonly projects: ProjectPrimitives[];
  readonly activeRuns: RunPrimitives[];
  readonly pause: string | null;
  readonly config: OrchestratorSettings;
  readonly recentEvents: FactoryEvent[];
  readonly dailyRuns: Record<string, DailyRunQuota>;
}

const RECENT_EVENTS = 50;
const DAY_MS = 24 * 60 * 60 * 1_000;

/** Vista global para el dashboard. */
export class GetFactoryStateUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly runRepository: RunRepository,
    private readonly getRateLimitPause: GetRateLimitPauseUseCase,
    private readonly events: FactoryEventPublisher,
    private readonly settings: FactorySettings,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(): Promise<FactoryState> {
    const [projects, activeRuns, pause] = await Promise.all([
      this.projectPersistenceService.findAll(),
      this.runRepository.findRunning(),
      this.getRateLimitPause.execute(),
    ]);
    const quotas = await Promise.all(
      projects.map((project) => this.quota(project)),
    );
    return {
      projects,
      activeRuns,
      pause,
      config: this.settings.orchestrator,
      recentEvents: this.events.latest(RECENT_EVENTS),
      dailyRuns: Object.fromEntries(
        projects.map((project, i) => [project.slug, quotas[i]!]),
      ),
    };
  }

  private async quota(project: ProjectPrimitives): Promise<DailyRunQuota> {
    const limit = this.settings.orchestrator.maxRunsPerProjectPerDay;
    const starts = await this.runRepository.startTimesSince(
      project.id,
      new Date(this.now() - DAY_MS),
    );
    // Hay hueco cuando la corrida que deja la cuenta en el tope sale de la ventana.
    const blocking =
      starts.length >= limit ? starts[starts.length - limit] : undefined;
    return {
      used: starts.length,
      limit,
      freesAt: blocking
        ? new Date(blocking.getTime() + DAY_MS).toISOString()
        : null,
    };
  }
}
