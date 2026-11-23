import { Injectable } from '@nestjs/common';
import type {
  RateLimitSnapshot,
  RunPrimitives,
  RunRepository,
  StoredRunEvent,
} from 'lib/factory';

@Injectable()
export class InMemoryRunRepository implements RunRepository {
  private readonly runs = new Map<string, RunPrimitives>();
  private readonly events = new Map<string, StoredRunEvent[]>();

  async save(run: RunPrimitives): Promise<void> {
    this.runs.set(run.id, structuredClone(run));
  }

  async getById(id: string): Promise<RunPrimitives | null> {
    const run = this.runs.get(id);
    return run ? structuredClone(run) : null;
  }

  async findByProject(
    projectId: string,
    take: number,
  ): Promise<RunPrimitives[]> {
    return this.newestFirst((run) => run.projectId === projectId).slice(
      0,
      take,
    );
  }

  async findByIssue(
    projectId: string,
    issueNumber: number,
    take: number,
  ): Promise<RunPrimitives[]> {
    return this.newestFirst(
      (run) => run.projectId === projectId && run.issueNumber === issueNumber,
    ).slice(0, take);
  }

  async findRunning(): Promise<RunPrimitives[]> {
    return this.newestFirst((run) => run.status === 'running').reverse();
  }

  async hasRunning(projectId: string): Promise<boolean> {
    return (
      this.newestFirst(
        (run) => run.projectId === projectId && run.status === 'running',
      ).length > 0
    );
  }

  async countStartedSince(projectId: string, since: Date): Promise<number> {
    return this.newestFirst(
      (run) =>
        run.projectId === projectId &&
        Date.parse(run.startedAt) > since.getTime(),
    ).length;
  }

  async startTimesSince(projectId: string, since: Date): Promise<Date[]> {
    return this.newestFirst(
      (run) =>
        run.projectId === projectId &&
        Date.parse(run.startedAt) > since.getTime(),
    )
      .map((run) => new Date(run.startedAt))
      .reverse();
  }

  async interruptRunning(reason: string): Promise<number> {
    let count = 0;
    for (const run of this.runs.values()) {
      if (run.status !== 'running') continue;
      this.runs.set(run.id, {
        ...run,
        status: 'interrupted',
        error: reason,
        finishedAt: new Date().toISOString(),
      });
      count += 1;
    }
    return count;
  }

  async appendEvent(runId: string, event: StoredRunEvent): Promise<void> {
    const events = this.events.get(runId) ?? [];
    events.push(structuredClone(event));
    this.events.set(runId, events);
  }

  async eventsAfter(
    runId: string,
    afterSeq: number,
    take: number,
  ): Promise<StoredRunEvent[]> {
    return (this.events.get(runId) ?? [])
      .filter((event) => event.seq > afterSeq)
      .slice(0, take)
      .map((event) => structuredClone(event));
  }

  async latestAgentUnavailable(agent: string): Promise<string | null> {
    const [latest] = this.newestFirst(
      (run) => run.agent === agent && run.outcome === 'agent-unavailable',
    );
    return latest?.finishedAt ?? null;
  }

  async latestRateLimit(): Promise<RateLimitSnapshot | null> {
    const all = [...this.events.values()]
      .flat()
      .filter(
        (event) =>
          event.kind === 'rate_limit' &&
          (event.payload.window ?? 'unknown') !== 'unknown',
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const payload = all[0]?.payload as
      | {
          utilization?: number | null;
          resetsAt?: number | null;
          status?: string;
        }
      | undefined;
    return payload
      ? {
          utilization: payload.utilization ?? null,
          resetsAt: payload.resetsAt ?? null,
          status: payload.status ?? 'unknown',
        }
      : null;
  }

  private newestFirst(
    predicate: (run: RunPrimitives) => boolean,
  ): RunPrimitives[] {
    return [...this.runs.values()]
      .filter(predicate)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map((run) => structuredClone(run));
  }
}
