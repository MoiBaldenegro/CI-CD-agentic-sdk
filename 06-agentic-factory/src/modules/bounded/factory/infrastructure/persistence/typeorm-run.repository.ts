import { Injectable } from '@nestjs/common';
import type {
  RateLimitSnapshot,
  RunPrimitives,
  RunRepository,
  StoredRunEvent,
} from 'lib/factory';
import { currentManager } from 'lib/persistence';
import { DataSource, MoreThan } from 'typeorm';
import { RunEventOrmEntity } from './run-event.orm-entity';
import { RunOrmEntity } from './run.orm-entity';

@Injectable()
export class TypeOrmRunRepository implements RunRepository {
  constructor(private readonly dataSource: DataSource) {}

  async save(run: RunPrimitives): Promise<void> {
    await this.runs().save(this.toOrm(run));
  }

  async getById(id: string): Promise<RunPrimitives | null> {
    const entity = await this.runs().findOne({ where: { id } });
    return entity ? this.toPrimitives(entity) : null;
  }

  async findByProject(
    projectId: string,
    take: number,
  ): Promise<RunPrimitives[]> {
    const entities = await this.runs().find({
      where: { projectId },
      order: { startedAt: 'DESC' },
      take,
    });
    return entities.map((entity) => this.toPrimitives(entity));
  }

  async findByIssue(
    projectId: string,
    issueNumber: number,
    take: number,
  ): Promise<RunPrimitives[]> {
    const entities = await this.runs().find({
      where: { projectId, issueNumber },
      order: { startedAt: 'DESC' },
      take,
    });
    return entities.map((entity) => this.toPrimitives(entity));
  }

  async findRunning(): Promise<RunPrimitives[]> {
    const entities = await this.runs().find({
      where: { status: 'running' },
      order: { startedAt: 'ASC' },
    });
    return entities.map((entity) => this.toPrimitives(entity));
  }

  hasRunning(projectId: string): Promise<boolean> {
    return this.runs().exists({ where: { projectId, status: 'running' } });
  }

  countStartedSince(projectId: string, since: Date): Promise<number> {
    return this.runs().count({
      where: { projectId, startedAt: MoreThan(since) },
    });
  }

  async startTimesSince(projectId: string, since: Date): Promise<Date[]> {
    const rows = await this.runs().find({
      select: { startedAt: true },
      where: { projectId, startedAt: MoreThan(since) },
      order: { startedAt: 'ASC' },
    });
    return rows.map((row) => row.startedAt);
  }

  async interruptRunning(reason: string): Promise<number> {
    const result = await this.runs().update(
      { status: 'running' },
      { status: 'interrupted', error: reason, finishedAt: new Date() },
    );
    return result.affected ?? 0;
  }

  async appendEvent(runId: string, event: StoredRunEvent): Promise<void> {
    await this.events().save(
      this.events().create({
        runId,
        seq: event.seq,
        kind: event.kind,
        payload: event.payload,
        createdAt: new Date(event.createdAt),
      }),
    );
  }

  async eventsAfter(
    runId: string,
    afterSeq: number,
    take: number,
  ): Promise<StoredRunEvent[]> {
    const rows = await this.events().find({
      where: { runId, seq: MoreThan(afterSeq) },
      order: { seq: 'ASC' },
      take,
    });
    return rows.map((row) => ({
      seq: row.seq,
      kind: row.kind,
      payload: row.payload,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async latestAgentUnavailable(agent: string): Promise<string | null> {
    const entity = await this.runs().findOne({
      where: { agent, outcome: 'agent-unavailable' },
      order: { finishedAt: 'DESC' },
    });
    return entity?.finishedAt ? entity.finishedAt.toISOString() : null;
  }

  async latestRateLimit(): Promise<RateLimitSnapshot | null> {
    // Solo ventanas conocidas (five_hour, seven_day...). Un rechazo sin
    // ventana suele ser propio de un modelo (p. ej. uno que pide créditos)
    // y no debe pausar toda la fábrica.
    const row = await this.events()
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

  private runs() {
    return currentManager(this.dataSource).getRepository(RunOrmEntity);
  }

  private events() {
    return currentManager(this.dataSource).getRepository(RunEventOrmEntity);
  }

  private toOrm(run: RunPrimitives): RunOrmEntity {
    return {
      ...run,
      startedAt: new Date(run.startedAt),
      finishedAt: run.finishedAt === null ? null : new Date(run.finishedAt),
    };
  }

  private toPrimitives(entity: RunOrmEntity): RunPrimitives {
    return {
      id: entity.id,
      projectId: entity.projectId,
      agent: entity.agent,
      model: entity.model,
      prompt: entity.prompt,
      status: entity.status,
      sessionId: entity.sessionId,
      resultText: entity.resultText,
      error: entity.error,
      costUsd: entity.costUsd,
      eventCount: entity.eventCount,
      issueNumber: entity.issueNumber,
      commitSha: entity.commitSha,
      role: entity.role,
      outcome: entity.outcome,
      startedAt: entity.startedAt.toISOString(),
      finishedAt: entity.finishedAt?.toISOString() ?? null,
    };
  }
}
