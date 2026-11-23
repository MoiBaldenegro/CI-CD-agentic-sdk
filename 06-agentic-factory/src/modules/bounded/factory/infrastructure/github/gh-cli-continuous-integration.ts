import { Injectable } from '@nestjs/common';
import type {
  ContinuousIntegration,
  FailingWorkflowRun,
  RepositoryRef,
} from 'lib/factory';
import { ghExecutable, run } from './gh-exec';

/** Ejecuciones recientes que se revisan para encontrar la última de cada workflow. */
const RECENT_RUNS = 30;
/** Líneas del log que van al issue. */
const LOG_TAIL_LINES = 40;
const LOG_TAIL_CHARS = 6_000;

interface GhRun {
  databaseId: number;
  workflowName: string;
  status: string;
  conclusion: string;
  headSha: string;
  displayTitle: string;
  url: string;
}

/** CI de GitHub Actions vía `gh` (la sesión de la máquina). */
@Injectable()
export class GhCliContinuousIntegration implements ContinuousIntegration {
  async failingRuns(repo: RepositoryRef): Promise<FailingWorkflowRun[]> {
    const output = await run(ghExecutable(), [
      'run',
      'list',
      '-R',
      `${repo.owner}/${repo.name}`,
      '--branch',
      repo.baseBranch,
      '--limit',
      String(RECENT_RUNS),
      '--json',
      'databaseId,workflowName,status,conclusion,headSha,displayTitle,url',
    ]);
    const failing: FailingWorkflowRun[] = [];
    for (const latest of latestCompletedByWorkflow(
      JSON.parse(output || '[]') as GhRun[],
    )) {
      if (latest.conclusion !== 'failure') continue;
      failing.push({
        workflow: latest.workflowName,
        runId: String(latest.databaseId),
        sha: latest.headSha,
        title: latest.displayTitle,
        url: latest.url,
        logTail: await this.failedLogTail(repo, latest.databaseId),
      });
    }
    return failing;
  }

  private async failedLogTail(
    repo: RepositoryRef,
    runId: number,
  ): Promise<string> {
    try {
      const log = await run(ghExecutable(), [
        'run',
        'view',
        String(runId),
        '-R',
        `${repo.owner}/${repo.name}`,
        '--log-failed',
      ]);
      return cleanLogTail(log);
    } catch {
      return '';
    }
  }
}

/** gh lista de la más nueva a la más vieja: la primera terminada de cada workflow manda. */
export function latestCompletedByWorkflow(runs: readonly GhRun[]): GhRun[] {
  const latest = new Map<string, GhRun>();
  for (const item of runs) {
    if (
      item.status !== 'completed' ||
      item.conclusion === 'cancelled' ||
      item.conclusion === 'skipped'
    ) {
      continue;
    }
    if (!latest.has(item.workflowName)) latest.set(item.workflowName, item);
  }
  return [...latest.values()];
}

/**
 * `gh run view --log-failed` antepone «job<TAB>paso<TAB>marca de tiempo» a cada
 * línea y deja colores ANSI. Se quitan y se guardan las últimas líneas.
 */
export function cleanLogTail(log: string): string {
  const lines = log
    .split(/\r?\n/)
    .map((line) => line.replace(/\x1b\[[0-9;]*m/g, ''))
    .map((line) =>
      line.replace(/^[^\t]*\t[^\t]*\t﻿?\d{4}-\d{2}-\d{2}T[\d:.]+Z ?/, ''),
    )
    .filter(
      (line) => line.trim() !== '' && !/^##\[(group|endgroup)\]/.test(line),
    );
  return lines
    .slice(-LOG_TAIL_LINES)
    .join('\n')
    .slice(-LOG_TAIL_CHARS)
    .replace(/```/g, "'''");
}
