import { ResourceNotFoundError } from '../../../domain/exceptions/ResourceNotFoundError.js';
import type { RunExecutionServicePort } from '../../../domain/services/contracts/RunExecutionService.port.js';

export class CancelRunUseCase {
  constructor(private readonly runExecutionService: RunExecutionServicePort) {}

  execute(id: string): { cancelled: true } {
    if (!this.runExecutionService.cancel(id)) {
      throw new ResourceNotFoundError(
        'RUN_NOT_RUNNING',
        `Run ${id} is not in progress`,
      );
    }
    return { cancelled: true };
  }
}
