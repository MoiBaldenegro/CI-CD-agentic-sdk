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
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Subject } from 'rxjs';
import { MoreThan, Repository } from 'typeorm';
import type { AgentEvent, AgentKind } from '../agents/agent-event';
import { AgentRunners, isAgentKind } from '../agents/agents.module';
import {
  buildSessionSystemPrompt,
  ensureMemoryFiles,
} from '../agents/memory-protocol';
import { GitWorkspace, type PublishResult } from '../github/git-workspace';
import { RESULT_FILE } from '../orchestrator/issue-protocol';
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
  private readonly busyProjects = new Set<string>();

  constructor(
    @InjectRepository(RunEntity)
    private readonly runs: Repository<RunEntity>,
    @InjectRepository(RunEventEntity)
    private readonly events: Repository<RunEventEntity>,
    private readonly projects: ProjectsService,
    private readonly runners: AgentRunners,
    private readonly git: GitWorkspace,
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
    return (await this.launch(project, input)).run;
  }

  /**
   * Lanza una corrida y devuelve también la promesa de su fin (para el
   * orquestador). En proyectos con GitHub: sincroniza el clon antes y
   * publica en la rama base después.
   */
  async launch(
    project: ProjectEntity,
    input: StartRunInput,
    options: { issueNumber?: number; commitMessage?: string } = {},
  ): Promise<{ run: RunEntity; finished: Promise<RunReport> }> {
    const slug = project.slug;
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
    const agent = isAgentKind(input.agent) ? input.agent : this.agentFor(project);

    if (input.model !== undefined && typeof input.model !== 'string') {
      throw new BadRequestException('model debe ser texto');
    }
    const model =
      (typeof input.model === 'string' && input.model.trim()) ||
      this.runners.defaultModel(agent);

    // Un solo agente a la vez por proyecto: comparten la misma carpeta.
    if (
      this.busyProjects.has(project.id) ||
      (await this.runs.exist({
        where: { projectId: project.id, status: 'running' },
      }))
    ) {
      throw new ConflictException(
        `El proyecto "${slug}" ya tiene una corrida en curso`,
      );
    }
    this.busyProjects.add(project.id);

    try {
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
          issueNumber: options.issueNumber ?? null,
          commitSha: null,
        }),
      );

      const live: LiveRun = {
        events: new Subject<StoredEvent>(),
        abort: new AbortController(),
      };
      this.live.set(run.id, live);

      const finished = this.execute(run, project, live, options).finally(() =>
        this.busyProjects.delete(project.id),
      );
      return { run, finished };
    } catch (error) {
      this.busyProjects.delete(project.id);
      throw error;
    }
  }

  /** Agente con el que correría el proyecto si no se indica otro. */
  agentFor(project: ProjectEntity): AgentKind {
    return isAgentKind(project.agent) ? project.agent : this.runners.defaultKind;
  }

  isBusy(projectId: string): boolean {
    return this.busyProjects.has(projectId);
  }

  activeCount(): number {
    return this.busyProjects.size;
  }

  /** Corridas de un proyecto iniciadas desde `since`. */
  countSince(projectId: string, since: Date): Promise<number> {
    return this.runs.count({
      where: { projectId, startedAt: MoreThan(since) },
    });
  }

  /** Último reporte de uso de la ventana de la suscripción (Claude Code). */
  async latestRateLimit(): Promise<{
    utilization: number | null;
    resetsAt: number | null;
    status: string;
  } | null> {
    // Solo ventanas conocidas (five_hour, seven_day...). Un rechazo sin
    // ventana suele ser propio de un modelo (p. ej. uno que pide créditos)
    // y no debe pausar toda la fábrica.
    const row = await this.events
      .createQueryBuilder('e')
      .where('e.kind = :kind', { kind: 'rate_limit' })
      .andWhere("coalesce(e.payload->>'window', 'unknown') <> 'unknown'")
      .orderBy('e.createdAt', 'DESC')
      .getOne();
    if (!row) return null;
    const payload = row.payload as {
      utilization?: number | null;
      resetsAt?: number | null;
      status?: string;
    };
    return {
      utilization: payload.utilization ?? null,
      resetsAt: payload.resetsAt ?? null,
      status: payload.status ?? 'unknown',
    };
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
    options: { commitMessage?: string },
  ): Promise<RunReport> {
    let seq = 0;
    let publish: PublishResult | null = null;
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
      const repo = repoOf(project);
      let startSha: string | null = null;

      if (repo) {
        // El clon queda idéntico a origin/<base> antes de trabajar.
        await this.git.sync(cwd, repo.url, project.baseBranch);
        await ensureMemoryFiles(cwd, project.name);
        startSha = await this.git.headSha(cwd);
      }
      await rm(join(cwd, RESULT_FILE), { force: true });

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

      // Solo se publica trabajo de corridas exitosas; lo de una corrida
      // fallida se descarta en la próxima sincronización.
      if (repo && outcome.ok) {
        publish = await this.git.publish(
          cwd,
          project.baseBranch,
          options.commitMessage ?? defaultCommitMessage(run.prompt),
          startSha,
        );
        record({ kind: 'publish', ...publish });
      }

      await writes;
      await this.runs.update(run.id, {
        status: outcome.ok ? 'succeeded' : 'failed',
        sessionId: outcome.sessionId,
        resultText: outcome.text || null,
        error: outcome.error,
        costUsd: outcome.costUsd,
        eventCount: seq,
        commitSha: publish?.commitSha ?? null,
        finishedAt: new Date(),
      });
      this.logger.log(
        `Corrida ${run.id} ${outcome.ok ? 'OK' : 'falló'} (${seq} eventos${publish?.commitSha ? `, commit ${publish.commitSha.slice(0, 7)}` : ''})`,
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

    return { run: await this.get(run.id), publish };
  }
}

export interface RunReport {
  readonly run: RunEntity;
  /** Resultado de publicar en GitHub (null si no aplica o la corrida falló). */
  readonly publish: PublishResult | null;
}

export function repoOf(
  project: ProjectEntity,
): { owner: string; name: string; url: string } | null {
  return project.repoOwner && project.repoName && project.repoUrl
    ? { owner: project.repoOwner, name: project.repoName, url: project.repoUrl }
    : null;
}

function defaultCommitMessage(prompt: string): string {
  const firstLine = prompt.split(/\r?\n/)[0].trim();
  return `factory: ${firstLine.length > 72 ? `${firstLine.slice(0, 69)}...` : firstLine}`;
}

function toStored(row: RunEventEntity): StoredEvent {
  return {
    seq: row.seq,
    kind: row.kind,
    payload: row.payload,
    createdAt: row.createdAt,
  };
}
