import { type AgentEvent, truncate } from '../agent-event';

type Json = Record<string, unknown>;

/**
 * Traduce una línea de `claude -p --output-format stream-json --verbose`
 * a eventos normalizados. Tipos desconocidos se ignoran.
 */
export function parseClaudeCodeLine(line: Json): AgentEvent[] {
  switch (line.type) {
    case 'system':
      return line.subtype === 'init' && typeof line.session_id === 'string'
        ? [
            {
              kind: 'session',
              sessionId: line.session_id,
              model: typeof line.model === 'string' ? line.model : null,
            },
          ]
        : [];

    case 'assistant':
      return contentOf(line).flatMap((block): AgentEvent[] => {
        if (block.type === 'text' && typeof block.text === 'string') {
          return block.text.trim() ? [{ kind: 'text', text: block.text }] : [];
        }
        if (block.type === 'tool_use' && typeof block.name === 'string') {
          return [{ kind: 'tool_call', tool: block.name, input: block.input }];
        }
        return [];
      });

    case 'user':
      return contentOf(line)
        .filter((block) => block.type === 'tool_result')
        .map((block) => ({
          kind: 'tool_result',
          isError: block.is_error === true,
          output: truncate(toolResultText(block.content)),
        }));

    case 'rate_limit_event': {
      const info = asObject(line.rate_limit_info);
      const window =
        typeof info.rateLimitType === 'string' ? info.rateLimitType : 'unknown';
      const windows = asObject(info.unifiedWindows);
      const current = asObject(windows[window]);
      return [
        {
          kind: 'rate_limit',
          window,
          status: typeof info.status === 'string' ? info.status : 'unknown',
          utilization: asNumber(current.utilization),
          resetsAt: asNumber(info.resetsAt),
        },
      ];
    }

    case 'result': {
      const usage = asObject(line.usage);
      const events: AgentEvent[] = [];
      const input =
        (asNumber(usage.input_tokens) ?? 0) +
        (asNumber(usage.cache_creation_input_tokens) ?? 0) +
        (asNumber(usage.cache_read_input_tokens) ?? 0);
      const output = asNumber(usage.output_tokens) ?? 0;

      if (input > 0 || output > 0) {
        events.push({
          kind: 'usage',
          inputTokens: input,
          outputTokens: output,
        });
      }

      events.push({
        kind: 'result',
        ok: line.subtype === 'success' && line.is_error !== true,
        text: typeof line.result === 'string' ? line.result : '',
        costUsd: asNumber(line.total_cost_usd),
        durationMs: asNumber(line.duration_ms),
      });
      return events;
    }

    default:
      return [];
  }
}

function contentOf(line: Json): Json[] {
  const content = asObject(line.message).content;
  return Array.isArray(content) ? content.map(asObject) : [];
}

function toolResultText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => asObject(part))
      .map((part) => (typeof part.text === 'string' ? part.text : ''))
      .join('\n');
  }
  return '';
}

function asObject(value: unknown): Json {
  return value !== null && typeof value === 'object' ? (value as Json) : {};
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
