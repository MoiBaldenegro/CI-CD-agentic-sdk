import type { RunPrimitives } from '../../../domain/Run.entity.js';
import { ResourceNotFoundError } from '../../../domain/exceptions/ResourceNotFoundError.js';
import type { RunRepository } from '../../../domain/outbound/RunRepository.port.js';

export class GetRunUseCase {
  constructor(private readonly runRepository: RunRepository) {}

  async execute(id: string): Promise<RunPrimitives> {
    const run = await this.runRepository.getById(id);
    if (run === null) {
      throw new ResourceNotFoundError(
        'RUN_NOT_FOUND',
        `Run ${id} was not found`,
      );
    }
    return run;
  }
}
