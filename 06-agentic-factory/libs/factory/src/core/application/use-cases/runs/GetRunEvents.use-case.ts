import type { StoredRunEvent } from '../../../domain/AgentEvent.js';
import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';
import type { GetRunUseCase } from './GetRun.use-case.js';

const PAGE = 1_000;

/** Eventos guardados de una corrida después de `afterSeq`. */
export class GetRunEventsUseCase {
  constructor(
    private readonly getRun: GetRunUseCase,
    private readonly runRepository: RunRepository,
  ) {}

  async execute(id: string, afterSeq = 0): Promise<StoredRunEvent[]> {
    await this.getRun.execute(id);
    return this.runRepository.eventsAfter(id, afterSeq, PAGE);
  }
}
