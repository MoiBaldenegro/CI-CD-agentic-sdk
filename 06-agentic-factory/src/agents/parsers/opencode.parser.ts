import { type AgentEvent, truncate } from '../agent-event';

type Json = Record<string, unknown>;

/**
 * Traduce una línea de `opencode run --format json` a eventos normalizados.
 * OpenCode no emite un evento de resultado final: el runner lo arma al cerrar.
 */
export function parseOpenCodeLine(line: Json): AgentEvent[] {
  const part = asObject(line.part);

  switch (line.type) {
    case 'step_start':
      return typeof line.sessionID === 'string'
        ? [{ kind: 'session', sessionId: line.sessionID, model: null }]
        : [];

    case 'text':
      return typeof part.text === 'string' && part.text.trim()
        ? [{ kind: 'text', text: part.text }]
        : [];

    case 'tool_use': {
      const tool = typeof part.tool === 'string' ? part.tool : 'desconocida';
      const state = asObject(part.state);
      const events: AgentEvent[] = [
        { kind: 'tool_call', tool, input: state.input },
      ];

      if (state.status === 'completed' || state.status === 'error') {
        const output =
          typeof state.output === 'string'
            ? state.output
            : typeof state.error === 'string'
              ? state.error
              : '';
        events.push({
          kind: 'tool_result',
          isError: state.status === 'error',
          output: truncate(output),
        });
      }
      return events;
    }

    case 'step_finish': {
      const tokens = asObject(part.tokens);
      const cache = asObject(tokens.cache);
      const input =
        (asNumber(tokens.input) ?? 0) +
        (asNumber(cache.read) ?? 0) +
        (asNumber(cache.write) ?? 0);
      const output =
        (asNumber(tokens.output) ?? 0) + (asNumber(tokens.reasoning) ?? 0);
      return input > 0 || output > 0
        ? [{ kind: 'usage', inputTokens: input, outputTokens: output }]
        : [];
    }

    case 'error': {
      const error = asObject(line.error);
      const data = asObject(error.data);
      const message =
        typeof data.message === 'string'
          ? data.message
          : typeof error.message === 'string'
            ? error.message
            : typeof error.name === 'string'
              ? error.name
              : 'Error de OpenCode';
      return [{ kind: 'error', message }];
    }

    default:
      return [];
  }
}

/** Costo informado por OpenCode en `step_finish` (si el proveedor lo da). */
export function openCodeStepCost(line: Json): number | null {
  return line.type === 'step_finish'
    ? asNumber(asObject(line.part).cost)
    : null;
}

function asObject(value: unknown): Json {
  return value !== null && typeof value === 'object' ? (value as Json) : {};
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
