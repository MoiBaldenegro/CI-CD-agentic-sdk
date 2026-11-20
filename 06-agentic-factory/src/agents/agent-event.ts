export type AgentKind = 'claude-code' | 'opencode';

export const AGENT_KINDS: readonly AgentKind[] = ['claude-code', 'opencode'];

/**
 * Evento normalizado de una corrida. Cada CLI emite su propio formato JSON;
 * los parsers lo traducen a esto para guardarlo y mostrarlo igual.
 */
export type AgentEvent =
  | { kind: 'session'; sessionId: string; model: string | null }
  | { kind: 'text'; text: string }
  | { kind: 'tool_call'; tool: string; input: unknown }
  | { kind: 'tool_result'; isError: boolean; output: string }
  | { kind: 'usage'; inputTokens: number; outputTokens: number }
  | {
      kind: 'rate_limit';
      window: string;
      status: string;
      utilization: number | null;
      resetsAt: number | null;
    }
  | {
      kind: 'result';
      ok: boolean;
      text: string;
      costUsd: number | null;
      durationMs: number | null;
    }
  | { kind: 'error'; message: string }
  /** Lo emite la fábrica (no el CLI) al publicar en GitHub. */
  | {
      kind: 'publish';
      commitSha: string | null;
      changed: boolean;
      foreignAuthors: string[];
    };

export const MAX_OUTPUT_CHARS = 4_000;

export function truncate(value: string, max = MAX_OUTPUT_CHARS): string {
  return value.length > max
    ? `${value.slice(0, max)}… [${value.length - max} caracteres más]`
    : value;
}
