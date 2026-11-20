import { Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import type { AgentEvent } from './agent-event';
import {
  RunAccumulator,
  type AgentRunOutcome,
  type AgentRunRequest,
  type AgentRunner,
} from './agent-runner';
import { runJsonlProcess } from './cli-process';
import { openCodeStepCost, parseOpenCodeLine } from './parsers/opencode.parser';

export interface OpenCodeRunnerConfig {
  readonly bin: string;
}

/** Sesión efímera de OpenCode (`opencode run --format json`). */
export class OpenCodeRunner implements AgentRunner {
  readonly kind = 'opencode' as const;
  private readonly logger = new Logger(OpenCodeRunner.name);

  constructor(private readonly config: OpenCodeRunnerConfig) {}

  async run(
    request: AgentRunRequest,
    onEvent: (event: AgentEvent) => void,
  ): Promise<AgentRunOutcome> {
    const args = ['run', '--format', 'json'];
    if (request.model) {
      args.push('--model', request.model);
    }
    args.push(request.prompt);

    this.logger.log(
      `opencode run cwd=${request.cwd} model=${request.model ?? 'default'} chars=${request.prompt.length}`,
    );

    // Las instrucciones de sistema van en un archivo temporal fuera del proyecto.
    const instructionsDir = await mkdtemp(join(tmpdir(), 'factory-opencode-'));
    const instructionsPath = join(instructionsDir, 'AGENTS.md');
    const state = new RunAccumulator();

    try {
      await writeFile(instructionsPath, request.systemPrompt, 'utf8');

      const process_ = await runJsonlProcess({
        command: this.config.bin,
        args,
        cwd: request.cwd,
        env: {
          ...process.env,
          OPENCODE_CONFIG_CONTENT: JSON.stringify({
            instructions: [instructionsPath],
            // Sin humano para aprobar: fuera del proyecto se deniega.
            permission: { external_directory: 'deny' },
          }),
        },
        timeoutMs: request.timeoutMs,
        signal: request.signal,
        onJson: (line) => {
          state.addCost(openCodeStepCost(line));
          for (const event of parseOpenCodeLine(line)) {
            if (state.accept(event)) {
              onEvent(event);
            }
          }
        },
      });

      if (process_.timedOut || process_.aborted) {
        return {
          ok: false,
          text: state.lastText,
          sessionId: state.sessionId,
          costUsd: state.costUsd,
          error: process_.timedOut
            ? `Excedió el tiempo máximo de ${request.timeoutMs} ms`
            : 'Corrida cancelada',
          timedOut: process_.timedOut,
        };
      }

      const ok = process_.exitCode === 0 && state.errors.length === 0;
      // OpenCode no tiene evento final: se emite uno para que ambas corridas
      // terminen igual en el historial.
      onEvent({
        kind: 'result',
        ok,
        text: state.lastText,
        costUsd: state.costUsd,
        durationMs: null,
      });

      return {
        ok,
        text: state.lastText,
        sessionId: state.sessionId,
        costUsd: state.costUsd,
        error: ok
          ? null
          : [...state.errors, process_.diagnostics]
              .filter(Boolean)
              .join('\n') || `opencode terminó con código ${process_.exitCode}`,
        timedOut: false,
      };
    } finally {
      await rm(instructionsDir, { recursive: true, force: true });
    }
  }
}

export function resolveOpenCodeBin(configured: string | undefined): string {
  if (configured) {
    return configured;
  }
  if (process.platform !== 'win32') {
    return 'opencode';
  }

  const candidates = [
    join(
      process.env.APPDATA ?? '',
      'npm',
      'node_modules',
      'opencode-ai',
      'bin',
      'opencode.exe',
    ),
    join(homedir(), '.opencode', 'bin', 'opencode.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'opencode', 'bin', 'opencode.exe'),
    ...(process.env.PATH ?? '')
      .split(delimiter)
      .filter(Boolean)
      .map((directory) => join(directory, 'opencode.exe')),
  ];

  return candidates.find((candidate) => existsSync(candidate)) ?? 'opencode';
}
