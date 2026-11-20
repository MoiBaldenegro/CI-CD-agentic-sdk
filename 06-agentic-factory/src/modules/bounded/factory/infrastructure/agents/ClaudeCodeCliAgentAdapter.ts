import { Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { AgentEvent } from 'lib/factory';
import {
  RunAccumulator,
  type AgentRunOutcome,
  type AgentRunRequest,
  type CliAgentRunner,
} from './cli-agent.runner';
import { runJsonlProcess } from './cli-process';
import { parseClaudeCodeLine } from './parsers/claude-code.parser';

export interface ClaudeCodeCliAgentAdapterConfig {
  readonly bin: string;
  /** Argumentos previos a los de claude (p. ej. un script cuando bin es node). */
  readonly binArgs?: readonly string[];
  readonly allowedTools: readonly string[];
  readonly disallowedTools: readonly string[];
}

/**
 * Sesión efímera de Claude Code (`claude -p`) usando la suscripción del
 * usuario logueado en la máquina. Sin persistencia de sesión: la memoria vive
 * en los archivos del proyecto.
 */
export class ClaudeCodeCliAgentAdapter implements CliAgentRunner {
  readonly kind = 'claude-code' as const;
  private readonly logger = new Logger(ClaudeCodeCliAgentAdapter.name);

  constructor(private readonly config: ClaudeCodeCliAgentAdapterConfig) {}

  async run(
    request: AgentRunRequest,
    onEvent: (event: AgentEvent) => void,
  ): Promise<AgentRunOutcome> {
    const args = [
      ...(this.config.binArgs ?? []),
      ...buildClaudeArgs(request, this.config),
    ];
    const state = new RunAccumulator();

    this.logger.log(
      `claude -p cwd=${request.cwd} model=${request.model ?? 'default'} chars=${request.prompt.length}`,
    );

    const process_ = await runJsonlProcess({
      command: this.config.bin,
      args,
      cwd: request.cwd,
      env: subscriptionEnv(),
      stdin: request.prompt,
      timeoutMs: request.timeoutMs,
        idleTimeoutMs: request.idleTimeoutMs,
      signal: request.signal,
      onJson: (line) => {
        for (const event of parseClaudeCodeLine(line)) {
          if (state.accept(event)) {
            onEvent(event);
          }
        }
      },
    });

    if (process_.timedOut || process_.stalled || process_.aborted) {
      return {
        ok: false,
        text: state.lastText,
        sessionId: state.sessionId,
        costUsd: state.costUsd,
        error: process_.stalled
            ? `Sin actividad del agente durante ${request.idleTimeoutMs} ms: el proveedor no responde`
            : process_.timedOut
          ? `Excedió el tiempo máximo de ${request.timeoutMs} ms`
          : 'Corrida cancelada',
        timedOut: process_.timedOut,
          stalled: process_.stalled,
      };
    }

    const result = state.result;
    const ok = result !== null && result.ok && process_.exitCode === 0;

    return {
      ok,
      text: result?.text || state.lastText,
      sessionId: state.sessionId,
      costUsd: state.costUsd,
      error: ok
        ? null
        : [
            ...state.errors,
            result?.ok === false ? result.text : '',
            process_.diagnostics,
          ]
            .filter(Boolean)
            .join('\n') || `claude terminó con código ${process_.exitCode}`,
      timedOut: false,
      stalled: false,
    };
  }
}

export function buildClaudeArgs(
  request: AgentRunRequest,
  config: ClaudeCodeCliAgentAdapterConfig,
): string[] {
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    // Ediciones de archivos sin preguntar; todo lo que pida permiso y no
    // esté en allowedTools se deniega solo (no hay humano para aprobar).
    '--permission-mode',
    'acceptEdits',
    '--permission-prompts',
    'none',
    // Sesión efímera y aislada de la configuración del usuario.
    '--no-session-persistence',
    '--setting-sources',
    '',
    '--strict-mcp-config',
    '--append-system-prompt',
    request.systemPrompt,
  ];

  if (request.model) {
    args.push('--model', request.model);
  }
  if (config.allowedTools.length > 0) {
    args.push('--allowedTools', config.allowedTools.join(','));
  }
  if (config.disallowedTools.length > 0) {
    args.push('--disallowedTools', config.disallowedTools.join(','));
  }

  return args;
}

/**
 * Entorno del hijo sin credenciales de API: así Claude Code usa la sesión de
 * la suscripción en lugar de cobrar por token.
 */
export function subscriptionEnv(
  base: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const env = { ...base };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  return env;
}

export function resolveClaudeBin(configured: string | undefined): string {
  if (configured) {
    return configured;
  }
  if (process.platform === 'win32') {
    const local = join(homedir(), '.local', 'bin', 'claude.exe');
    if (existsSync(local)) {
      return local;
    }
  }
  return 'claude';
}
