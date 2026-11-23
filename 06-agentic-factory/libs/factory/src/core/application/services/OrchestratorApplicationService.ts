import type { RunExecutionServicePort } from '../../domain/services/contracts/RunExecutionService.port.js';
import type {
  FactorySettings,
  OrchestratorSettings,
} from '../FactorySettings.js';
import type {
  FactoryState,
  GetFactoryStateUseCase,
} from '../use-cases/orchestrator/GetFactoryState.use-case.js';
import type {
  GetInboxUseCase,
  InboxItem,
} from '../use-cases/orchestrator/GetInbox.use-case.js';
import type { GetRateLimitPauseUseCase } from '../use-cases/orchestrator/GetRateLimitPause.use-case.js';
import type {
  RunOrchestratorTickUseCase,
  TickAction,
} from '../use-cases/orchestrator/RunOrchestratorTick.use-case.js';

export class OrchestratorApplicationService {
  constructor(
    private readonly runOrchestratorTickUseCase: RunOrchestratorTickUseCase,
    private readonly getRateLimitPauseUseCase: GetRateLimitPauseUseCase,
    private readonly getFactoryStateUseCase: GetFactoryStateUseCase,
    private readonly getInboxUseCase: GetInboxUseCase,
    private readonly runExecutionService: RunExecutionServicePort,
    private readonly settings: FactorySettings,
  ) {}

  get config(): OrchestratorSettings {
    return this.settings.orchestrator;
  }

  tick(): Promise<TickAction[]> {
    return this.runOrchestratorTickUseCase.execute();
  }

  rateLimitPause(): Promise<string | null> {
    return this.getRateLimitPauseUseCase.execute();
  }

  state(): Promise<FactoryState> {
    return this.getFactoryStateUseCase.execute();
  }

  inbox(): Promise<InboxItem[]> {
    return this.getInboxUseCase.execute();
  }

  /** Apagado del servidor: corta las sesiones de agente en curso. */
  shutdown(): void {
    this.runExecutionService.abortAll();
  }
}
