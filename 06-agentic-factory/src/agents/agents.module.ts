import { Injectable, Module } from '@nestjs/common';
import { AGENT_KINDS, type AgentKind } from './agent-event';
import type { AgentRunner } from './agent-runner';
import { ClaudeCodeRunner, resolveClaudeBin } from './claude-code.runner';
import { OpenCodeRunner, resolveOpenCodeBin } from './opencode.runner';

const DEFAULT_ALLOWED_TOOLS = [
  'Read',
  'Edit',
  'Write',
  'Glob',
  'Grep',
  'TodoWrite',
  // git solo de lectura: commit y push los hace la fábrica.
  'Bash(git status:*)',
  'Bash(git diff:*)',
  'Bash(git log:*)',
  'Bash(git show:*)',
  'Bash(npm:*)',
  'Bash(pnpm:*)',
  'Bash(npx:*)',
  'Bash(node:*)',
  'Bash(ls:*)',
  'Bash(mkdir:*)',
];

// Herramientas que no tienen sentido en una sesión desatendida.
const DEFAULT_DISALLOWED_TOOLS = [
  'CronCreate',
  'CronDelete',
  'RemoteTrigger',
  'PushNotification',
  'SendMessage',
  'ScheduleWakeup',
  'DesignSync',
  'EnterWorktree',
  'ExitWorktree',
  'Monitor',
];

const DEFAULT_TIMEOUT_MS = 30 * 60 * 1_000;

@Injectable()
export class AgentRunners {
  private readonly runners: Record<AgentKind, AgentRunner>;
  readonly defaultKind: AgentKind;
  readonly timeoutMs: number;
  private readonly models: Record<AgentKind, string | null>;

  constructor() {
    this.runners = {
      'claude-code': new ClaudeCodeRunner({
        bin: resolveClaudeBin(env('CLAUDE_BIN')),
        allowedTools: list('CLAUDE_ALLOWED_TOOLS', DEFAULT_ALLOWED_TOOLS),
        disallowedTools: list(
          'CLAUDE_DISALLOWED_TOOLS',
          DEFAULT_DISALLOWED_TOOLS,
        ),
      }),
      opencode: new OpenCodeRunner({
        bin: resolveOpenCodeBin(env('OPENCODE_BIN')),
      }),
    };
    this.models = {
      'claude-code': env('CLAUDE_MODEL') ?? null,
      opencode: env('OPENCODE_MODEL') ?? null,
    };

    const configured = env('DEFAULT_AGENT');
    this.defaultKind = isAgentKind(configured) ? configured : 'claude-code';

    const timeout = Number(env('AGENT_TIMEOUT_MS') ?? DEFAULT_TIMEOUT_MS);
    this.timeoutMs =
      Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS;
  }

  get(kind: AgentKind): AgentRunner {
    return this.runners[kind];
  }

  defaultModel(kind: AgentKind): string | null {
    return this.models[kind];
  }
}

export function isAgentKind(value: unknown): value is AgentKind {
  return (
    typeof value === 'string' &&
    (AGENT_KINDS as readonly string[]).includes(value)
  );
}

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function list(name: string, fallback: readonly string[]): string[] {
  const value = env(name);
  return value
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : [...fallback];
}

@Module({
  providers: [AgentRunners],
  exports: [AgentRunners],
})
export class AgentsModule {}
