import { parseClaudeCodeLine } from '../src/agents/parsers/claude-code.parser';
import {
  openCodeStepCost,
  parseOpenCodeLine,
} from '../src/agents/parsers/opencode.parser';

describe('parseClaudeCodeLine', () => {
  it('init -> session', () => {
    expect(
      parseClaudeCodeLine({
        type: 'system',
        subtype: 'init',
        session_id: 's-1',
        model: 'claude-sonnet-5-5',
      }),
    ).toEqual([
      { kind: 'session', sessionId: 's-1', model: 'claude-sonnet-5-5' },
    ]);
  });

  it('assistant -> text y tool_call (ignora thinking y texto vacío)', () => {
    const events = parseClaudeCodeLine({
      type: 'assistant',
      message: {
        content: [
          { type: 'thinking', thinking: '' },
          { type: 'text', text: '  ' },
          { type: 'text', text: 'Creo el archivo' },
          { type: 'tool_use', name: 'Write', input: { file_path: 'hola.txt' } },
        ],
      },
    });
    expect(events).toEqual([
      { kind: 'text', text: 'Creo el archivo' },
      { kind: 'tool_call', tool: 'Write', input: { file_path: 'hola.txt' } },
    ]);
  });

  it('user tool_result -> tool_result (texto o bloques, con error)', () => {
    expect(
      parseClaudeCodeLine({
        type: 'user',
        message: {
          content: [
            { type: 'tool_result', content: 'ok' },
            {
              type: 'tool_result',
              is_error: true,
              content: [{ type: 'text', text: 'denegado' }],
            },
          ],
        },
      }),
    ).toEqual([
      { kind: 'tool_result', isError: false, output: 'ok' },
      { kind: 'tool_result', isError: true, output: 'denegado' },
    ]);
  });

  it('rate_limit_event -> rate_limit con utilización de la ventana', () => {
    expect(
      parseClaudeCodeLine({
        type: 'rate_limit_event',
        rate_limit_info: {
          status: 'allowed',
          resetsAt: 1795140600,
          rateLimitType: 'five_hour',
          unifiedWindows: { five_hour: { utilization: 0.69 } },
        },
      }),
    ).toEqual([
      {
        kind: 'rate_limit',
        window: 'five_hour',
        status: 'allowed',
        utilization: 0.69,
        resetsAt: 1795140600,
      },
    ]);
  });

  it('result -> usage + result', () => {
    expect(
      parseClaudeCodeLine({
        type: 'result',
        subtype: 'success',
        is_error: false,
        result: 'LISTO',
        total_cost_usd: 0.1,
        duration_ms: 2872,
        usage: {
          input_tokens: 4,
          cache_creation_input_tokens: 10,
          cache_read_input_tokens: 6,
          output_tokens: 152,
        },
      }),
    ).toEqual([
      { kind: 'usage', inputTokens: 20, outputTokens: 152 },
      {
        kind: 'result',
        ok: true,
        text: 'LISTO',
        costUsd: 0.1,
        durationMs: 2872,
      },
    ]);
  });

  it('result con error -> ok false', () => {
    const [event] = parseClaudeCodeLine({
      type: 'result',
      subtype: 'error_max_turns',
      is_error: true,
    });
    expect(event).toMatchObject({ kind: 'result', ok: false });
  });

  it('ignora tipos desconocidos', () => {
    expect(parseClaudeCodeLine({ type: 'algo_nuevo' })).toEqual([]);
  });
});

describe('parseOpenCodeLine', () => {
  it('step_start -> session', () => {
    expect(
      parseOpenCodeLine({ type: 'step_start', sessionID: 'ses_1' }),
    ).toEqual([{ kind: 'session', sessionId: 'ses_1', model: null }]);
  });

  it('tool_use completado -> tool_call + tool_result', () => {
    expect(
      parseOpenCodeLine({
        type: 'tool_use',
        part: {
          tool: 'write',
          state: {
            status: 'completed',
            input: { filePath: 'a.txt' },
            output: 'hecho',
          },
        },
      }),
    ).toEqual([
      { kind: 'tool_call', tool: 'write', input: { filePath: 'a.txt' } },
      { kind: 'tool_result', isError: false, output: 'hecho' },
    ]);
  });

  it('tool_use con error', () => {
    const events = parseOpenCodeLine({
      type: 'tool_use',
      part: {
        tool: 'bash',
        state: { status: 'error', input: {}, error: 'denied' },
      },
    });
    expect(events[1]).toEqual({
      kind: 'tool_result',
      isError: true,
      output: 'denied',
    });
  });

  it('text y step_finish (tokens y costo)', () => {
    expect(
      parseOpenCodeLine({ type: 'text', part: { text: 'LISTO' } }),
    ).toEqual([{ kind: 'text', text: 'LISTO' }]);
    const finish = {
      type: 'step_finish',
      part: {
        cost: 0.02,
        tokens: {
          input: 100,
          output: 4,
          reasoning: 6,
          cache: { read: 50, write: 0 },
        },
      },
    };
    expect(parseOpenCodeLine(finish)).toEqual([
      { kind: 'usage', inputTokens: 150, outputTokens: 10 },
    ]);
    expect(openCodeStepCost(finish)).toBe(0.02);
  });

  it('error -> error', () => {
    expect(
      parseOpenCodeLine({
        type: 'error',
        error: { name: 'X', data: { message: 'sin cuota' } },
      }),
    ).toEqual([{ kind: 'error', message: 'sin cuota' }]);
  });
});
