import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AgentEvent } from 'lib/factory';
import { RunAccumulator } from '../cli-agent.runner';
import {
  buildClaudeArgs,
  ClaudeCodeCliAgentAdapter,
  subscriptionEnv,
} from '../ClaudeCodeCliAgentAdapter';
import { runJsonlProcess } from '../cli-process';

const request = {
  prompt: 'haz algo',
  cwd: '.',
  model: null,
  systemPrompt: 'SISTEMA',
  timeoutMs: 10_000,
  idleTimeoutMs: 10_000,
};

describe('buildClaudeArgs', () => {
  it('sesión efímera, sin prompts de permiso y aislada de la config del usuario', () => {
    const args = buildClaudeArgs(request, {
      bin: 'claude',
      allowedTools: ['Read', 'Bash(git:*)'],
      disallowedTools: ['CronCreate'],
    });
    const after = (flag: string) => args[args.indexOf(flag) + 1];

    expect(args[0]).toBe('-p');
    expect(after('--output-format')).toBe('stream-json');
    expect(args).toContain('--verbose');
    expect(after('--permission-prompts')).toBe('none');
    expect(args).toContain('--no-session-persistence');
    expect(after('--setting-sources')).toBe('');
    expect(args).toContain('--strict-mcp-config');
    expect(after('--append-system-prompt')).toBe('SISTEMA');
    expect(after('--allowedTools')).toBe('Read,Bash(git:*)');
    expect(after('--disallowedTools')).toBe('CronCreate');
    // El prompt va por stdin, no como argumento.
    expect(args).not.toContain('haz algo');
    expect(args).not.toContain('--model');
  });

  it('agrega --model cuando se pide', () => {
    const args = buildClaudeArgs(
      { ...request, model: 'sonnet' },
      {
        bin: 'claude',
        allowedTools: [],
        disallowedTools: [],
      },
    );
    expect(args[args.indexOf('--model') + 1]).toBe('sonnet');
    expect(args).not.toContain('--allowedTools');
  });

  it('quita las credenciales de API para usar la suscripción', () => {
    const env = subscriptionEnv({
      ANTHROPIC_API_KEY: 'sk',
      ANTHROPIC_AUTH_TOKEN: 't',
      PATH: '/bin',
    });
    expect(env).toEqual({ PATH: '/bin' });
  });
});

describe('RunAccumulator', () => {
  it('ignora sesiones repetidas y guarda el último texto y el resultado', () => {
    const state = new RunAccumulator();
    expect(state.accept({ kind: 'session', sessionId: 'a', model: null })).toBe(
      true,
    );
    expect(state.accept({ kind: 'session', sessionId: 'a', model: null })).toBe(
      false,
    );
    state.accept({ kind: 'text', text: 'uno' });
    state.accept({ kind: 'text', text: 'dos' });
    state.accept({
      kind: 'result',
      ok: true,
      text: 'fin',
      costUsd: 0.5,
      durationMs: 1,
    });
    state.addCost(0.25);
    expect(state.lastText).toBe('dos');
    expect(state.result?.text).toBe('fin');
    expect(state.costUsd).toBe(0.75);
  });
});

describe('procesos CLI (con un falso claude)', () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'factory-cli-'));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Script node que imita la salida stream-json de claude. */
  async function fakeCli(name: string, body: string): Promise<string> {
    const path = join(dir, `${name}.js`);
    await writeFile(path, body, 'utf8');
    return path;
  }

  it('runJsonlProcess entrega JSON por líneas y separa lo que no es JSON', async () => {
    const script = await fakeCli(
      'jsonl',
      `process.stdout.write('{"a":1}\\nruido\\n{"b"');
       setTimeout(() => { process.stdout.write(':2}\\n'); process.stderr.write('aviso'); }, 20);`,
    );
    const lines: unknown[] = [];
    const result = await runJsonlProcess({
      command: process.execPath,
      args: [script],
      cwd: dir,
      env: process.env,
      timeoutMs: 5_000,
      onJson: (line) => lines.push(line),
    });
    expect(lines).toEqual([{ a: 1 }, { b: 2 }]);
    expect(result.exitCode).toBe(0);
    expect(result.diagnostics).toContain('ruido');
    expect(result.diagnostics).toContain('aviso');
  });

  it('corta por timeout', async () => {
    const script = await fakeCli('lento', 'setTimeout(() => {}, 60_000);');
    const result = await runJsonlProcess({
      command: process.execPath,
      args: [script],
      cwd: dir,
      env: process.env,
      timeoutMs: 300,
      onJson: () => undefined,
    });
    expect(result.timedOut).toBe(true);
  });

  it('corta por inactividad aunque falte para el timeout (proveedor sin respuesta)', async () => {
    const script = await fakeCli(
      'callado',
      `process.stdout.write('{"a":1}\\n'); setTimeout(() => {}, 60_000);`,
    );
    const result = await runJsonlProcess({
      command: process.execPath,
      args: [script],
      cwd: dir,
      env: process.env,
      timeoutMs: 30_000,
      idleTimeoutMs: 400,
      onJson: () => undefined,
    });
    expect(result.stalled).toBe(true);
    expect(result.timedOut).toBe(false);
  });

  it('ClaudeCodeCliAgentAdapter: recibe el prompt por stdin y arma el resultado', async () => {
    const script = await fakeCli(
      'claude',
      `let input = '';
       process.stdin.on('data', (d) => (input += d)).on('end', () => {
         const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
         out({ type: 'system', subtype: 'init', session_id: 's-9', model: 'm' });
         out({ type: 'assistant', message: { content: [{ type: 'text', text: 'recibí: ' + input }] } });
         out({ type: 'result', subtype: 'success', result: 'fin', total_cost_usd: 0.01, duration_ms: 5, usage: { input_tokens: 1, output_tokens: 2 } });
       });`,
    );
    // node como bin y el script como primer argumento.
    const runner = new ClaudeCodeCliAgentAdapter({
      bin: process.execPath,
      binArgs: [script],
      allowedTools: [],
      disallowedTools: [],
    });
    const events: AgentEvent[] = [];
    const outcome = await runner.run(
      { ...request, cwd: dir, prompt: 'hola' },
      (e) => events.push(e),
    );

    expect(events.map((e) => e.kind)).toEqual([
      'session',
      'text',
      'usage',
      'result',
    ]);
    expect(events[1]).toEqual({ kind: 'text', text: 'recibí: hola' });
    expect(outcome).toMatchObject({
      ok: true,
      text: 'fin',
      sessionId: 's-9',
      costUsd: 0.01,
      error: null,
    });
  });
});
