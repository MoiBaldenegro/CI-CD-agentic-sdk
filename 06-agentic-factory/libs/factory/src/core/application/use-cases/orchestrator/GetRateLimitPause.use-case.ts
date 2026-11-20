import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';
import type { FactorySettings } from '../../FactorySettings.js';

/**
 * Mensaje de pausa si la ventana de la suscripción de Claude está por
 * agotarse (null = se puede trabajar). Solo frena a Claude Code.
 */
export class GetRateLimitPauseUseCase {
  constructor(
    private readonly runRepository: RunRepository,
    private readonly settings: FactorySettings,
  ) {}

  async execute(now = Date.now()): Promise<string | null> {
    const latest = await this.runRepository.latestRateLimit();
    if (!latest || latest.resetsAt === null || latest.resetsAt * 1000 <= now) {
      return null;
    }

    const resets = new Date(latest.resetsAt * 1000).toISOString();
    if (latest.status !== 'allowed' && latest.status !== 'allowed_warning') {
      return `Suscripción de Claude limitada (${latest.status}) hasta ${resets}`;
    }
    if (
      latest.utilization !== null &&
      latest.utilization >= this.settings.orchestrator.rateLimitPauseAt
    ) {
      return `Ventana de Claude al ${Math.round(latest.utilization * 100)}%; pausa hasta ${resets}`;
    }
    return null;
  }
}
