import {
  AgentKind,
  type AgentEvent,
  type AgentGateway,
  type AgentKindValue,
  type AgentSessionOutcome,
  type AgentSessionRequest,
} from 'lib/factory';
import type { CliAgentConfig } from '../../../../../global/agent.config';
import {
  ClaudeCodeCliAgentAdapter,
  resolveClaudeBin,
} from './ClaudeCodeCliAgentAdapter';
import type { CliAgentRunner } from './cli-agent.runner';
import {
  OpenCodeCliAgentAdapter,
  resolveOpenCodeBin,
} from './OpenCodeCliAgentAdapter';

/** Elige el CLI (Claude Code u OpenCode) de cada sesión. */
export class CliAgentGateway implements AgentGateway {
  readonly defaultKind: AgentKind;
  private readonly runners: Record<AgentKindValue, CliAgentRunner>;

  constructor(private readonly config: CliAgentConfig) {
    this.defaultKind = AgentKind.from(config.defaultKind);
    this.runners = {
      'claude-code': new ClaudeCodeCliAgentAdapter({
        bin: resolveClaudeBin(config.claude.bin),
        allowedTools: config.claude.allowedTools,
        disallowedTools: config.claude.disallowedTools,
      }),
      opencode: new OpenCodeCliAgentAdapter({
        bin: resolveOpenCodeBin(config.opencode.bin),
      }),
    };
  }

  defaultModel(kind: AgentKind): string | null {
    return this.config.models[kind.value];
  }

  runSession(
    kind: AgentKind,
    request: AgentSessionRequest,
    onEvent: (event: AgentEvent) => void,
  ): Promise<AgentSessionOutcome> {
    return this.runners[kind.value].run(
      {
        prompt: request.prompt,
        cwd: request.workingDirectory,
        model: request.model,
        systemPrompt: request.systemPrompt,
        timeoutMs: this.config.timeoutMs,
        idleTimeoutMs: this.config.idleTimeoutMs,
        signal: request.signal,
      },
      onEvent,
    );
  }
}
