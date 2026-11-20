import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { GitHubIssues, type Issue } from '../github/github-issues';
import type { RepoRef } from '../github/git-workspace';
import type { ProjectEntity } from '../persistence/entities';
import { ProjectsService } from '../projects/projects.service';
import { repoOf, RunsService, type RunReport } from '../runs/runs.service';
import {
  buildIssuePrompt,
  parseIssueResult,
  pickNextIssue,
  planNewIssues,
  RESULT_FILE,
  type IssueResult,
} from './issue-protocol';

export interface OrchestratorConfig {
  readonly enabled: boolean;
  readonly pollMs: number;
  readonly maxConcurrent: number;
  readonly maxRunsPerProjectPerDay: number;
  readonly maxOpenIssues: number;
  /** Fracción de la ventana de la suscripción a partir de la cual se pausa. */
  readonly rateLimitPauseAt: number;
}

export interface TickAction {
  readonly project: string;
  readonly action: 'started' | 'skipped' | 'recovered';
  readonly detail: string;
}

/**
 * Bucle de la fábrica: cada `pollMs` revisa los proyectos con autopilot,
 * toma el issue factory:ready más prioritario y lanza una sesión. Al terminar,
 * cierra el issue y abre los siguientes, o lo deja en needs-human/blocked/review.
 */
@Injectable()
export class OrchestratorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OrchestratorService.name);
  readonly config: OrchestratorConfig = loadConfig();
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private lastPause: string | null = null;
  private readonly recovered = new Set<string>();

  constructor(
    private readonly projects: ProjectsService,
    private readonly runs: RunsService,
    private readonly issues: GitHubIssues,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.enabled) {
      this.logger.warn('Orquestador apagado (ORCHESTRATOR_ENABLED=false)');
      return;
    }
    this.logger.log(
      `Orquestador cada ${this.config.pollMs / 1000}s, máx ${this.config.maxConcurrent} corridas, pausa al ${Math.round(this.config.rateLimitPauseAt * 100)}% de la ventana`,
    );
    this.timer = setInterval(() => void this.tick(), this.config.pollMs);
    setTimeout(() => void this.tick(), 2_000);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<TickAction[]> {
    if (this.ticking) return [];
    this.ticking = true;
    const actions: TickAction[] = [];

    try {
      // La ventana de 5 h es de la suscripción de Claude: solo frena a
      // los proyectos que corren con Claude Code.
      const pause = await this.rateLimitPause();
      if (pause && pause !== this.lastPause) this.logger.warn(pause);
      if (!pause && this.lastPause) this.logger.log('Ventana de la suscripción disponible de nuevo');
      this.lastPause = pause;

      for (const project of await this.projects.listAutopilot()) {
        if (this.runs.activeCount() >= this.config.maxConcurrent) break;
        if (this.runs.isBusy(project.id)) continue;
        if (pause && this.runs.agentFor(project) === 'claude-code') {
          actions.push({ project: project.slug, action: 'skipped', detail: pause });
          continue;
        }
        const repo = repoOf(project);
        if (!repo) continue;

        try {
          let open = await this.issues.listOpen(repo);

          if (!this.recovered.has(project.id)) {
            // Issues que quedaron "in-progress" de un arranque anterior.
            for (const issue of open.filter((i) => i.labels.includes('factory:in-progress'))) {
              await this.issues.setStatus(repo, issue, 'ready');
              await this.issues.comment(repo, issue.number, 'La fábrica se reinició durante este trabajo; vuelve a la cola.');
              actions.push({ project: project.slug, action: 'recovered', detail: `#${issue.number}` });
            }
            this.recovered.add(project.id);
            open = await this.issues.listOpen(repo);
          }

          const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
          if ((await this.runs.countSince(project.id, since)) >= this.config.maxRunsPerProjectPerDay) {
            actions.push({ project: project.slug, action: 'skipped', detail: 'tope de corridas del día' });
            continue;
          }

          const issue = pickNextIssue(open);
          if (!issue) continue;

          await this.issues.setStatus(repo, issue, 'in-progress');
          const working: Issue = {
            ...issue,
            labels: [...issue.labels.filter((l) => !l.startsWith('factory:')), 'factory:in-progress'],
          };
          const launched = await this.runs.launch(
            project,
            { prompt: buildIssuePrompt(issue, { ...repo, baseBranch: project.baseBranch }, open) },
            { issueNumber: issue.number, commitMessage: `${issue.title} (#${issue.number})` },
          );
          await this.issues.comment(
            repo,
            issue.number,
            `La fábrica tomó este issue: corrida \`${launched.run.id}\` con ${launched.run.agent}${launched.run.model ? ` (${launched.run.model})` : ''}.`,
          );
          actions.push({ project: project.slug, action: 'started', detail: `#${issue.number} → ${launched.run.id}` });

          void launched.finished
            .then((report) => this.conclude(project, repo, working, report))
            .catch((error: unknown) =>
              this.logger.error(`No se pudo cerrar #${issue.number} de ${project.slug}: ${String(error)}`),
            );
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          this.logger.error(`Proyecto ${project.slug}: ${message}`);
          actions.push({ project: project.slug, action: 'skipped', detail: message.slice(0, 300) });
        }
      }
    } finally {
      this.ticking = false;
    }
    return actions;
  }

  /** Lleva el issue a su estado final según lo que dejó el agente. */
  async conclude(
    project: ProjectEntity,
    repo: RepoRef,
    issue: Issue,
    report: RunReport,
  ): Promise<void> {
    const { run, publish } = report;
    const commitLine = publish?.commitSha
      ? `Commit: ${publish.commitSha}`
      : 'Sin cambios en el repositorio.';

    if (run.status !== 'succeeded') {
      await this.issues.setStatus(repo, issue, 'review');
      await this.issues.comment(
        repo,
        issue.number,
        `La corrida \`${run.id}\` falló y no se publicó nada.\n\n\`\`\`\n${(run.error ?? 'sin detalle').slice(0, 1500)}\n\`\`\``,
      );
      return;
    }

    const result = await this.readResult(project);
    if (!result) {
      await this.issues.setStatus(repo, issue, 'review');
      await this.issues.comment(
        repo,
        issue.number,
        `El agente terminó sin dejar \`${RESULT_FILE}\` válido; revisa su trabajo.\n\n${commitLine}\n\n${(run.resultText ?? '').slice(0, 3000)}`,
      );
      return;
    }

    if (publish && publish.foreignAuthors.length > 0) {
      await this.issues.setStatus(repo, issue, 'review');
      await this.issues.comment(
        repo,
        issue.number,
        `Atención: hay commits firmados con otra identidad (${publish.foreignAuthors.join(', ')}). Revísalos antes de seguir.\n\n${result.summary}\n\n${commitLine}`,
      );
      return;
    }

    if (result.status === 'needs-human') {
      await this.issues.setStatus(repo, issue, 'needs-human');
      await this.issues.comment(
        repo,
        issue.number,
        `**Necesito ayuda humana.**\n\n${result.humanRequest ?? 'El agente no explicó qué necesita.'}\n\n${result.summary}\n\n${commitLine}\n\nCuando lo resuelvas, comenta aquí y regresa la etiqueta a \`factory:ready\`.`,
      );
      return;
    }

    if (result.status === 'blocked') {
      await this.issues.setStatus(repo, issue, 'blocked');
      await this.issues.comment(repo, issue.number, `**Bloqueado.**\n\n${result.summary}\n\n${commitLine}`);
      return;
    }

    const created = await this.openNextIssues(repo, issue, result);
    await this.issues.comment(
      repo,
      issue.number,
      [
        result.summary || 'Hecho.',
        '',
        commitLine,
        created.length > 0
          ? `Siguientes: ${created.map((n) => `#${n}`).join(', ')}`
          : 'No se propusieron siguientes acciones.',
      ].join('\n'),
    );
    await this.issues.close(repo, issue);
    this.logger.log(`#${issue.number} de ${project.slug} cerrado; siguientes: ${created.join(', ') || 'ninguno'}`);
  }

  private async openNextIssues(repo: RepoRef, parent: Issue, result: IssueResult): Promise<number[]> {
    const open = (await this.issues.listOpen(repo)).filter((i) => i.number !== parent.number);
    const planned = planNewIssues(result.nextIssues, open, this.config.maxOpenIssues, parent.number);
    const created: number[] = [];
    for (const issue of planned) {
      created.push(await this.issues.create(repo, issue));
    }
    return created;
  }

  private async readResult(project: ProjectEntity): Promise<IssueResult | null> {
    const path = join(this.projects.directoryOf(project), RESULT_FILE);
    try {
      return parseIssueResult(await readFile(path, 'utf8'));
    } catch {
      return null;
    } finally {
      await rm(path, { force: true });
    }
  }

  /** Mensaje de pausa si la ventana de la suscripción está por agotarse. */
  async rateLimitPause(now = Date.now()): Promise<string | null> {
    const latest = await this.runs.latestRateLimit();
    if (!latest || latest.resetsAt === null || latest.resetsAt * 1000 <= now) {
      return null;
    }
    const resets = new Date(latest.resetsAt * 1000).toISOString();
    if (latest.status !== 'allowed' && latest.status !== 'allowed_warning') {
      return `Suscripción limitada (${latest.status}) hasta ${resets}`;
    }
    if (latest.utilization !== null && latest.utilization >= this.config.rateLimitPauseAt) {
      return `Ventana de la suscripción al ${Math.round(latest.utilization * 100)}%; pausa hasta ${resets}`;
    }
    return null;
  }
}

function loadConfig(): OrchestratorConfig {
  const number = (name: string, fallback: number) => {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  return {
    enabled: process.env.ORCHESTRATOR_ENABLED?.trim() !== 'false',
    pollMs: number('POLL_INTERVAL_MS', 60_000),
    maxConcurrent: number('MAX_CONCURRENT_RUNS', 1),
    maxRunsPerProjectPerDay: number('MAX_RUNS_PER_PROJECT_PER_DAY', 20),
    maxOpenIssues: number('MAX_OPEN_ISSUES', 20),
    rateLimitPauseAt: Math.min(1, number('RATE_LIMIT_PAUSE_AT', 0.9)),
  };
}
