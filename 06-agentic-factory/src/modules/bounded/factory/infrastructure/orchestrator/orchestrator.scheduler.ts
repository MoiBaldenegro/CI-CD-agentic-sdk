import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import {
  OrchestratorApplicationService,
  RunApplicationService,
} from 'lib/factory';

const FIRST_TICK_DELAY_MS = 2_000;

/** Dispara el bucle de la fábrica cada POLL_INTERVAL_MS. */
@Injectable()
export class OrchestratorScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(OrchestratorScheduler.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly orchestrator: OrchestratorApplicationService,
    private readonly runs: RunApplicationService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.runs.interruptStaleRuns();

    const config = this.orchestrator.config;
    if (!config.enabled) {
      this.logger.warn('Orquestador apagado (ORCHESTRATOR_ENABLED=false)');
      return;
    }
    this.logger.log(
      `Orquestador cada ${config.pollMs / 1000}s, máx ${config.maxConcurrent} corridas, pausa al ${Math.round(config.rateLimitPauseAt * 100)}% de la ventana`,
    );
    this.timer = setInterval(() => void this.tick(), config.pollMs);
    setTimeout(() => void this.tick(), FIRST_TICK_DELAY_MS).unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.orchestrator.shutdown();
  }

  private async tick(): Promise<void> {
    try {
      await this.orchestrator.tick();
    } catch (error: unknown) {
      this.logger.error(`Vuelta del orquestador falló: ${String(error)}`);
    }
  }
}
