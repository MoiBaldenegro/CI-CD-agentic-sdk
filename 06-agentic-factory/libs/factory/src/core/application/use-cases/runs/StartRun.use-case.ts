import type { RunPrimitives } from '../../../domain/Run.entity.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type { RunExecutionServicePort } from '../../../domain/services/contracts/RunExecutionService.port.js';
import type { AgentKind } from '../../../domain/value-objects/agent/AgentKind.vo.js';

export interface StartRunCommand {
  readonly prompt: string;
  readonly agent: AgentKind | null;
  readonly model: string | null;
}

/** Corrida manual (fuera del flujo de issues). Devuelve sin esperar a que termine. */
export class StartRunUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly runExecutionService: RunExecutionServicePort,
  ) {}

  async execute(
    slug: string,
    command: StartRunCommand,
  ): Promise<RunPrimitives> {
    const project = await this.projectPersistenceService.getBySlug(slug);
    const launched = await this.runExecutionService.launch(project, command);
    return launched.run;
  }
}
