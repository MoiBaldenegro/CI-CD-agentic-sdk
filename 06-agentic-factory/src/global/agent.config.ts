import { resolve } from 'node:path';
import { AgentKind, type AgentKindValue } from 'lib/factory';

/** Directorio raíz donde los agentes tienen permitido trabajar (ver AGENTS.md). */
export const AGENT_WORK_ROOT = resolve(process.cwd(), 'work-directory');

export interface CliAgentConfig {
  readonly defaultKind: AgentKindValue;
  readonly timeoutMs: number;
  /** Sin salida del CLI durante este tiempo = proveedor sin respuesta. */
  readonly idleTimeoutMs: number;
  readonly models: Record<AgentKindValue, string | null>;
  readonly claude: {
    /** Vacío = se busca el binario instalado. */
    readonly bin: string | undefined;
    readonly allowedTools: string[];
    readonly disallowedTools: string[];
  };
  readonly opencode: {
    readonly bin: string | undefined;
  };
}

const DEFAULT_TIMEOUT_MS = 30 * 60 * 1_000;
const DEFAULT_IDLE_TIMEOUT_MS = 10 * 60 * 1_000;

const DEFAULT_CLAUDE_ALLOWED_TOOLS = [
  'Read',
  'Edit',
  'Write',
  'Glob',
  'Grep',
  'TodoWrite',
  'WebFetch',
  'WebSearch',
  // Shell completo: el agente descarga, instala, prueba y mide solo (no hay humano
  // que apruebe comandos). Lo peligroso se niega en DEFAULT_CLAUDE_DISALLOWED_TOOLS.
  'Bash',
  'PowerShell',
];

// git que escribe y gh: commit, push y ramas los hace la fábrica.
const SHELL_DENY = [
  'git commit',
  'git push',
  'git checkout',
  'git switch',
  'git reset',
  'git rebase',
  'git merge',
  'git remote',
  'git config',
  'gh',
  'rm -rf /',
  'rm -rf ~',
  'Remove-Item -Recurse -Force C:',
];

// Herramientas que no tienen sentido en una sesión desatendida.
const DEFAULT_CLAUDE_DISALLOWED_TOOLS = [
  ...SHELL_DENY.flatMap((cmd) => [`Bash(${cmd}:*)`, `PowerShell(${cmd}:*)`]),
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

export function resolveCliAgentConfig(): CliAgentConfig {
  const configured = optionalEnv('DEFAULT_AGENT');
  const timeout = Number(optionalEnv('AGENT_TIMEOUT_MS') ?? DEFAULT_TIMEOUT_MS);
  const idle = Number(
    optionalEnv('AGENT_IDLE_TIMEOUT_MS') ?? DEFAULT_IDLE_TIMEOUT_MS,
  );

  return {
    defaultKind: AgentKind.isValid(configured) ? configured : 'claude-code',
    timeoutMs:
      Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
    idleTimeoutMs:
      Number.isFinite(idle) && idle > 0 ? idle : DEFAULT_IDLE_TIMEOUT_MS,
    models: {
      'claude-code': optionalEnv('CLAUDE_MODEL') ?? null,
      opencode: optionalEnv('OPENCODE_MODEL') ?? null,
    },
    claude: {
      bin: optionalEnv('CLAUDE_BIN'),
      allowedTools: listEnv(
        'CLAUDE_ALLOWED_TOOLS',
        DEFAULT_CLAUDE_ALLOWED_TOOLS,
      ),
      disallowedTools: listEnv(
        'CLAUDE_DISALLOWED_TOOLS',
        DEFAULT_CLAUDE_DISALLOWED_TOOLS,
      ),
    },
    opencode: {
      bin: optionalEnv('OPENCODE_BIN'),
    },
  };
}

function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value !== undefined && value.length > 0 ? value : undefined;
}

function listEnv(name: string, fallback: readonly string[]): string[] {
  const value = optionalEnv(name);
  return value
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : [...fallback];
}
