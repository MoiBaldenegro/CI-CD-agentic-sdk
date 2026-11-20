import { randomUUID } from 'node:crypto';
import { DomainValidationError } from './exceptions/DomainValidationError.js';
import type { AgentKind } from './value-objects/agent/AgentKind.vo.js';
import type { IssueRole } from './value-objects/issue/IssueRole.vo.js';
import type { RunOutcome } from './value-objects/run/RunOutcome.vo.js';
import { RunStatus } from './value-objects/run/RunStatus.vo.js';

export const MAX_PROMPT_CHARS = 50_000;

export interface StartRunProps {
  readonly projectId: string;
  readonly agent: AgentKind;
  readonly model: string | null;
  readonly prompt: string;
  /** Issue de GitHub que trabaja (null = corrida manual). */
  readonly issueNumber?: number | null;
  readonly role?: IssueRole | null;
  readonly startedAt?: Date;
}

export interface FinishRunProps {
  readonly ok: boolean;
  readonly sessionId: string | null;
  readonly resultText: string | null;
  readonly error: string | null;
  readonly costUsd: number | null;
  readonly eventCount: number;
  readonly commitSha: string | null;
}

/** Una sesión efímera de un CLI de agente sobre un proyecto. */
export interface RunPrimitives {
  id: string;
  projectId: string;
  agent: string;
  model: string | null;
  prompt: string;
  status: string;
  sessionId: string | null;
  resultText: string | null;
  error: string | null;
  costUsd: number | null;
  eventCount: number;
  issueNumber: number | null;
  commitSha: string | null;
  role: string | null;
  /** Cómo la concluyó el orquestador (null = manual o en curso). */
  outcome: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export class Run {
  private constructor(private readonly primitives: RunPrimitives) {}

  static start(props: StartRunProps): RunPrimitives {
    const prompt = props.prompt.trim();

    if (prompt.length === 0 || prompt.length > MAX_PROMPT_CHARS) {
      throw new DomainValidationError(
        'RUN_PROMPT_INVALID',
        `Prompt is required (max ${MAX_PROMPT_CHARS} characters)`,
      );
    }

    return {
      id: randomUUID(),
      projectId: props.projectId,
      agent: props.agent.value,
      model: props.model,
      prompt,
      status: RunStatus.running().value,
      sessionId: null,
      resultText: null,
      error: null,
      costUsd: null,
      eventCount: 0,
      issueNumber: props.issueNumber ?? null,
      commitSha: null,
      role: props.role?.value ?? null,
      outcome: null,
      startedAt: (props.startedAt ?? new Date()).toISOString(),
      finishedAt: null,
    };
  }

  static fromPrimitives(primitives: RunPrimitives): Run {
    return new Run({ ...primitives });
  }

  finish(props: FinishRunProps): RunPrimitives {
    const next = props.ok ? RunStatus.succeeded() : RunStatus.failed();
    RunStatus.from(this.primitives.status).assertTransitionTo(next);

    return {
      ...this.primitives,
      status: next.value,
      sessionId: props.sessionId ?? this.primitives.sessionId,
      resultText: props.resultText,
      error: props.error,
      costUsd: props.costUsd,
      eventCount: props.eventCount,
      commitSha: props.commitSha,
      finishedAt: new Date().toISOString(),
    };
  }

  /** El proceso del servidor terminó con la corrida a medias. */
  interrupt(reason: string): RunPrimitives {
    RunStatus.from(this.primitives.status).assertTransitionTo(
      RunStatus.interrupted(),
    );

    return {
      ...this.primitives,
      status: RunStatus.interrupted().value,
      error: reason,
      finishedAt: new Date().toISOString(),
    };
  }

  conclude(outcome: RunOutcome): RunPrimitives {
    return { ...this.primitives, outcome: outcome.value };
  }

  toPrimitives(): RunPrimitives {
    return { ...this.primitives };
  }
}
