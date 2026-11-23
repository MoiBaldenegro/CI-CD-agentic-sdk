import { Logger } from '@nestjs/common';
import type { AgentEvent, StoredRunEvent } from '../AgentEvent.js';
import type { ProjectPrimitives } from '../Project.entity.js';
import { Run, type RunPrimitives } from '../Run.entity.js';
import { ResourceConflictError } from '../exceptions/ResourceConflictError.js';
import type { AgentGateway } from '../outbound/AgentGateway.port.js';
import type { FactoryEventPublisher } from '../outbound/FactoryEventPublisher.port.js';
import type {
  ProjectVerifier,
  VerifyResult,
} from '../outbound/ProjectVerifier.port.js';
import type { ProjectWorkspace } from '../outbound/ProjectWorkspace.port.js';
import type {
  PublishResult,
  RepositoryHost,
} from '../outbound/RepositoryHost.port.js';
import type { RunEventStream } from '../outbound/RunEventStream.port.js';
import type { RunRepository } from '../outbound/RunRepository.port.js';
import { AgentKind } from '../value-objects/agent/AgentKind.vo.js';
import { RepositoryRef } from '../value-objects/project/RepositoryRef.vo.js';
import type { RunOutcome } from '../value-objects/run/RunOutcome.vo.js';
import type {
  LaunchedRun,
  LaunchRunRequest,
  RunExecutionServicePort,
  RunReport,
} from './contracts/RunExecutionService.port.js';
import { buildSessionSystemPrompt } from './SessionMemoryProtocol.js';

export class RunExecutionService implements RunExecutionServicePort {
  private readonly logger = new Logger(RunExecutionService.name);
  private readonly busyProjects = new Set<string>();
  private readonly aborts = new Map<string, AbortController>();

  constructor(
    private readonly runs: RunRepository,
    private readonly agents: AgentGateway,
    private readonly repositories: RepositoryHost,
    private readonly workspace: ProjectWorkspace,
    private readonly verifier: ProjectVerifier,
    private readonly stream: RunEventStream,
    private readonly events: FactoryEventPublisher,
  ) {}

  async launch(
    project: ProjectPrimitives,
    request: LaunchRunRequest,
  ): Promise<LaunchedRun> {
    const agent = request.agent ?? this.agentFor(project);
    const model = request.model?.trim() || this.agents.defaultModel(agent);

    // Un solo agente a la vez por proyecto: comparten la misma carpeta.
    if (
      this.busyProjects.has(project.id) ||
      (await this.runs.hasRunning(project.id))
    ) {
      throw new ResourceConflictError(
        'PROJECT_BUSY',
        `Project "${project.slug}" already has a run in progress`,
      );
    }

    const run = Run.start({
      projectId: project.id,
      agent,
      model,
      prompt: request.prompt,
      issueNumber: request.issueNumber ?? null,
      role: request.role ?? null,
    });

    this.busyProjects.add(project.id);
    try {
      await this.runs.save(run);
    } catch (error) {
      this.busyProjects.delete(project.id);
      throw error;
    }

    const abort = new AbortController();
    this.aborts.set(run.id, abort);
    this.stream.open(run.id);
    this.events.emit('run.started', project.slug, {
      runId: run.id,
      agent: run.agent,
      model: run.model,
      issueNumber: run.issueNumber,
      role: run.role,
    });

    const finished = this.execute(run, project, request, abort.signal).finally(
      () => {
        this.busyProjects.delete(project.id);
        this.aborts.delete(run.id);
      },
    );
    return { run, finished };
  }

  agentFor(project: ProjectPrimitives): AgentKind {
    return AgentKind.optional(project.agent) ?? this.agents.defaultKind;
  }

  isBusy(projectId: string): boolean {
    return this.busyProjects.has(projectId);
  }

  activeCount(): number {
    return this.busyProjects.size;
  }

  cancel(runId: string): boolean {
    const abort = this.aborts.get(runId);
    abort?.abort();
    return abort !== undefined;
  }

  async conclude(run: RunPrimitives, outcome: RunOutcome): Promise<void> {
    await this.runs.save(Run.fromPrimitives(run).conclude(outcome));
  }

  async recordPhase(project: ProjectPrimitives): Promise<string | null> {
    if (!project.repository) return null;
    // Si hay una corrida en curso, su commit ya lleva el project.yml.
    if (this.busyProjects.has(project.id)) return null;
    this.busyProjects.add(project.id);
    try {
      const cwd = this.workspace.resolve(project.directory);
      const repo = RepositoryRef.from(
        project.repository.owner,
        project.repository.name,
        project.repository.baseBranch,
      );
      await this.repositories.sync(cwd, repo);
      const startSha = await this.repositories.headSha(cwd);
      await this.workspace.prepare(project.directory, project);
      const result = await this.repositories.publish(
        cwd,
        repo,
        `chore(factory): fase ${project.phase}`,
        startSha,
      );
      return result.commitSha;
    } catch (error) {
      this.logger.warn(
        `No se pudo publicar la fase de ${project.slug}: ${String(error)}`,
      );
      return null;
    } finally {
      this.busyProjects.delete(project.id);
    }
  }

  interruptStale(): Promise<number> {
    return this.runs.interruptRunning(
      'El servidor se reinició durante la corrida',
    );
  }

  abortAll(): void {
    for (const abort of this.aborts.values()) abort.abort();
  }

  private async execute(
    run: RunPrimitives,
    project: ProjectPrimitives,
    request: LaunchRunRequest,
    signal: AbortSignal,
  ): Promise<RunReport> {
    let current = run;
    let seq = 0;
    let publish: PublishResult | null = null;
    let verify: VerifyResult | null = null;
    let agentUnavailable = false;
    // Las escrituras se encadenan para que los eventos queden en orden.
    let writes: Promise<unknown> = Promise.resolve();

    const record = (event: AgentEvent) => {
      seq += 1;
      const { kind, ...payload } = event;
      const stored: StoredRunEvent = {
        seq,
        kind,
        payload: payload as Record<string, unknown>,
        createdAt: new Date().toISOString(),
      };
      writes = writes
        .then(() => this.runs.appendEvent(run.id, stored))
        .then(() => this.stream.push(run.id, stored))
        .catch((error: unknown) =>
          this.logger.error(
            `No se pudo guardar el evento ${stored.seq} de ${run.id}: ${String(error)}`,
          ),
        );
      if (event.kind === 'session') {
        current = { ...current, sessionId: event.sessionId };
        const snapshot = current;
        writes = writes.then(() => this.runs.save(snapshot));
      }
    };

    try {
      const cwd = this.workspace.resolve(project.directory);
      const repo = project.repository
        ? RepositoryRef.from(
            project.repository.owner,
            project.repository.name,
            project.repository.baseBranch,
          )
        : null;
      let startSha: string | null = null;

      if (repo) {
        // El clon queda idéntico a origin/<base> antes de trabajar.
        await this.repositories.sync(cwd, repo);
        startSha = await this.repositories.headSha(cwd);
        // Archivos de la fábrica: van en el commit de esta corrida.
        await this.workspace.prepare(project.directory, project);
      }
      await this.workspace.clearResult(project.directory);

      const outcome = await this.agents.runSession(
        AgentKind.from(run.agent),
        {
          prompt: run.prompt,
          workingDirectory: cwd,
          model: run.model,
          systemPrompt: buildSessionSystemPrompt(cwd),
          signal,
        },
        record,
      );

      agentUnavailable = outcome.stalled;
      const secrets = await this.workspace.readSecrets(project.directory);

      // Revisor determinista: la suite de tests decide si se publica.
      if (outcome.ok && request.verify) {
        verify = await this.verifier.verify(cwd, {
          signal,
          env: Object.fromEntries(secrets),
        });
        if (verify.ran) {
          record({
            kind: 'verify',
            ok: verify.ok,
            command: verify.command,
            output: verify.output.slice(-4000),
          });
        }
      }

      // Solo se publica trabajo de corridas exitosas; lo de una corrida
      // fallida se descarta en la próxima sincronización.
      if (repo && outcome.ok && (verify === null || verify.ok)) {
        publish = await this.repositories.publish(
          cwd,
          repo,
          request.commitMessage ?? defaultCommitMessage(run.prompt),
          startSha,
          [...secrets.values()],
        );
        record({
          kind: 'publish',
          commitSha: publish.commitSha,
          changed: publish.changed,
          foreignAuthors: publish.foreignAuthors,
          secrets: publish.secrets.map(
            (secret) => `${secret.file} (${secret.kind})`,
          ),
        });
      }

      await writes;
      current = Run.fromPrimitives(current).finish({
        ok: outcome.ok,
        sessionId: outcome.sessionId,
        resultText: outcome.text || null,
        error: outcome.error,
        costUsd: outcome.costUsd,
        eventCount: seq,
        commitSha: publish?.commitSha ?? null,
      });
      await this.runs.save(current);
      this.logger.log(
        `Corrida ${run.id} ${outcome.ok ? 'OK' : 'falló'} (${seq} eventos${publish?.commitSha ? `, commit ${publish.commitSha.slice(0, 7)}` : ''})`,
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Corrida ${run.id} falló: ${message}`);
      record({ kind: 'error', message });
      await writes;
      current = Run.fromPrimitives(current).finish({
        ok: false,
        sessionId: current.sessionId,
        resultText: null,
        error: message,
        costUsd: null,
        eventCount: seq,
        commitSha: null,
      });
      await this.runs
        .save(current)
        .catch((saveError: unknown) =>
          this.logger.error(
            `No se pudo cerrar la corrida ${run.id}: ${String(saveError)}`,
          ),
        );
    } finally {
      this.stream.close(run.id);
    }

    this.events.emit('run.finished', project.slug, {
      runId: run.id,
      status: current.status,
      issueNumber: current.issueNumber,
      commitSha: current.commitSha,
    });
    return { run: current, publish, verify, agentUnavailable };
  }
}

function defaultCommitMessage(prompt: string): string {
  const firstLine = prompt.split(/\r?\n/)[0].trim();
  return `factory: ${firstLine.length > 72 ? `${firstLine.slice(0, 69)}...` : firstLine}`;
}
