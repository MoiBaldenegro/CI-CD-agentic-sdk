import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Subject } from 'rxjs';
import { MoreThan, Repository } from 'typeorm';
import type { AgentEvent, AgentKind } from '../agents/agent-event';
import { AgentRunners, isAgentKind } from '../agents/agents.module';
import { buildSessionSystemPrompt } from '../agents/memory-protocol';
import {
  ProjectEntity,
  RunEntity,
  RunEventEntity,
} from '../persistence/entities';
import { ProjectsService } from '../projects/projects.service';

const MAX_PROMPT_CHARS = 50_000;

export interface StartRunInput {
  readonly prompt?: unknown;
  readonly agent?: unknown;
  readonly model?: unknown;
}

/** Evento ya persistido, tal como se entrega a la API y al stream. */
export interface StoredEvent {
  readonly seq: number;
  readonly kind: string;
  readonly payload: Record<string, unknown>;
  readonly createdAt: Date;
}

interface LiveRun {
  readonly events: Subject<StoredEvent>;
  readonly abort: AbortController;
}

@Injectable()
export class RunsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RunsService.name);
  private readonly live = new Map<string, LiveRun>();

  constructor(
    @InjectRepository(RunEntity)
    private readonly runs: Repository<RunEntity>,
    @InjectRepository(RunEventEntity)
    private readonly events: Repository<RunEventEntity>,
    private readonly projects: ProjectsService,
    private readonly runners: AgentRunners,
  ) {}

  /** Corridas que quedaron "running" de un arranque anterior ya no existen. */
  async onModuleInit(): Promise<void> {
    const result = await this.runs.update(
      { status: 'running' },
      {
        status: 'interrupted',
        error: 'El servidor se reinició durante la corrida',
        finishedAt: new Date(),
      },
    );
    if (result.affected) {
      this.logger.warn(`${result.affected} corridas marcadas como interrupted`);
    }
  }

  onApplicationShutdown(): void {
    for (const run of this.live.values()) {
      run.abort.abort();
    }
  }

  async start(slug: string, input: StartRunInput): Promise<RunEntity> {
    const project = await this.projects.get(slug);
    const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
    if (prompt.length === 0 || prompt.length > MAX_PROMPT_CHARS) {
      throw new BadRequestException(
        `prompt es requerido (máx. ${MAX_PROMPT_CHARS} caracteres)`,
      );
    }

    if (input.agent !== undefined && !isAgentKind(input.agent)) {
      throw new BadRequestException(
        'agent debe ser "claude-code" u "opencode"',
      );
    }
    const agent = isAgentKind(input.agent)
      ? input.agent
      : this.runners.defaultKind;

    if (input.model !== undefined && typeof input.model !== 'string') {
      throw new BadRequestException('model debe ser texto');
    }
    const model =
      (typeof input.model === 'string' && input.model.trim()) ||
      this.runners.defaultModel(agent);

    // Un solo agente a la vez por proyecto: comparten la misma carpeta.
    if (
      await this.runs.exist({
        where: { projectId: project.id, status: 'running' },
      })
    ) {
      throw new ConflictException(
        `El proyecto "${slug}" ya tiene una corrida en curso`,
      );
    }

    const run = await this.runs.save(
      this.runs.create({
        projectId: project.id,
        agent,
        model,
        prompt,
        status: 'running',
        sessionId: null,
        resultText: null,
        error: null,
        costUsd: null,
        eventCount: 0,
        finishedAt: null,
      }),
    );

    const live: LiveRun = {
      events: new Subject<StoredEvent>(),
      abort: new AbortController(),
    };
    this.live.set(run.id, live);

    void this.execute(run, project, live);
    return run;
  }

  async get(id: string): Promise<RunEntity> {
    const run = await this.runs.findOne({ where: { id } });
    if (!run) {
      throw new NotFoundException(`No existe la corrida ${id}`);
    }
    return run;
  }

  async listForProject(slug: string): Promise<RunEntity[]> {
    const project = await this.projects.get(slug);
    return this.runs.find({
      where: { projectId: project.id },
      order: { startedAt: 'DESC' },
      take: 50,
    });
  }

  async eventsAfter(id: string, after = 0): Promise<StoredEvent[]> {
    await this.get(id);
    const rows = await this.events.find({
      where: { runId: id, seq: MoreThan(after) },
      order: { seq: 'ASC' },
      take: 1_000,
    });
    return rows.map(toStored);
  }

  /** Stream en vivo de la corrida; null si ya terminó. */
  liveEvents(id: string): Subject<StoredEvent> | null {
    return this.live.get(id)?.events ?? null;
  }

  cancel(id: string): boolean {
    const live = this.live.get(id);
    live?.abort.abort();
    return live !== undefined;
  }

  private async execute(
    run: RunEntity,
    project: ProjectEntity,
    live: LiveRun,
  ): Promise<void> {
    let seq = 0;
    // Las escrituras se encadenan para que los eventos queden en orden.
    let writes: Promise<unknown> = Promise.resolve();

    const record = (event: AgentEvent) => {
      seq += 1;
      const { kind, ...payload } = event;
      const row = this.events.create({
        runId: run.id,
        seq,
        kind,
        payload: payload as Record<string, unknown>,
      });
      writes = writes
        .then(() => this.events.save(row))
        .then((saved) => live.events.next(toStored(saved)))
        .catch((error: unknown) =>
          this.logger.error(
            `No se pudo guardar el evento ${seq} de ${run.id}: ${String(error)}`,
          ),
        );
      if (event.kind === 'session') {
        writes = writes.then(() =>
          this.runs.update(run.id, { sessionId: event.sessionId }),
        );
      }
    };

    try {
      const cwd = this.projects.directoryOf(project);
      const outcome = await this.runners.get(run.agent as AgentKind).run(
        {
          prompt: run.prompt,
          cwd,
          model: run.model,
          systemPrompt: buildSessionSystemPrompt(cwd),
          timeoutMs: this.runners.timeoutMs,
          signal: live.abort.signal,
        },
        record,
      );

      await writes;
      await this.runs.update(run.id, {
        status: outcome.ok ? 'succeeded' : 'failed',
        sessionId: outcome.sessionId,
        resultText: outcome.text || null,
        error: outcome.error,
        costUsd: outcome.costUsd,
        eventCount: seq,
        finishedAt: new Date(),
      });
      this.logger.log(
        `Corrida ${run.id} ${outcome.ok ? 'OK' : 'falló'} (${seq} eventos, $${outcome.costUsd ?? '?'})`,
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Corrida ${run.id} falló: ${message}`);
      record({ kind: 'error', message });
      await writes;
      await this.runs.update(run.id, {
        status: 'failed',
        error: message,
        eventCount: seq,
        finishedAt: new Date(),
      });
    } finally {
      live.events.complete();
      this.live.delete(run.id);
    }
  }
}

function toStored(row: RunEventEntity): StoredEvent {
  return {
    seq: row.seq,
    kind: row.kind,
    payload: row.payload,
    createdAt: row.createdAt,
  };
}
