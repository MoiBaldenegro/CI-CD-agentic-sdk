import type { StoredRunEvent } from '../../domain/AgentEvent.js';
import type { RunPrimitives } from '../../domain/Run.entity.js';
import type { CancelRunUseCase } from '../use-cases/runs/CancelRun.use-case.js';
import type { GetRunUseCase } from '../use-cases/runs/GetRun.use-case.js';
import type { GetRunEventsUseCase } from '../use-cases/runs/GetRunEvents.use-case.js';
import type { InterruptStaleRunsUseCase } from '../use-cases/runs/InterruptStaleRuns.use-case.js';
import type { ListProjectRunsUseCase } from '../use-cases/runs/ListProjectRuns.use-case.js';
import type {
  StartRunCommand,
  StartRunUseCase,
} from '../use-cases/runs/StartRun.use-case.js';

export class RunApplicationService {
  constructor(
    private readonly startRunUseCase: StartRunUseCase,
    private readonly getRunUseCase: GetRunUseCase,
    private readonly listProjectRunsUseCase: ListProjectRunsUseCase,
    private readonly getRunEventsUseCase: GetRunEventsUseCase,
    private readonly cancelRunUseCase: CancelRunUseCase,
    private readonly interruptStaleRunsUseCase: InterruptStaleRunsUseCase,
  ) {}

  startRun(slug: string, command: StartRunCommand): Promise<RunPrimitives> {
    return this.startRunUseCase.execute(slug, command);
  }

  getRun(id: string): Promise<RunPrimitives> {
    return this.getRunUseCase.execute(id);
  }

  listProjectRuns(slug: string): Promise<RunPrimitives[]> {
    return this.listProjectRunsUseCase.execute(slug);
  }

  runEvents(id: string, afterSeq = 0): Promise<StoredRunEvent[]> {
    return this.getRunEventsUseCase.execute(id, afterSeq);
  }

  cancelRun(id: string): { cancelled: true } {
    return this.cancelRunUseCase.execute(id);
  }

  interruptStaleRuns(): Promise<number> {
    return this.interruptStaleRunsUseCase.execute();
  }
}
