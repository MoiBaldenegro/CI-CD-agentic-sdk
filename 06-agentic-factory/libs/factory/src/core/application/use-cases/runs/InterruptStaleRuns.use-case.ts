import { Logger } from '@nestjs/common';
import type { RunExecutionServicePort } from '../../../domain/services/contracts/RunExecutionService.port.js';

/** Al arrancar: las corridas "running" de un arranque anterior ya no existen. */
export class InterruptStaleRunsUseCase {
  private readonly logger = new Logger(InterruptStaleRunsUseCase.name);

  constructor(private readonly runExecutionService: RunExecutionServicePort) {}

  async execute(): Promise<number> {
    const count = await this.runExecutionService.interruptStale();
    if (count > 0) {
      this.logger.warn(`${count} corridas marcadas como interrupted`);
    }
    return count;
  }
}
