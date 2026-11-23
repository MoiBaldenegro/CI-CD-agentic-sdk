import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectVerifier, VerifyResult } from 'lib/factory';

/** Revisor determinista de proyectos Node: instala dependencias y corre `test`. */
export class NpmProjectVerifier implements ProjectVerifier {
  constructor(private readonly timeoutMs = 10 * 60_000) {}

  verify(
    directory: string,
    options: { signal?: AbortSignal; env?: Record<string, string> },
  ): Promise<VerifyResult> {
    return verifyProject(directory, { ...options, timeoutMs: this.timeoutMs });
  }
}

interface Step {
  readonly command: string;
  readonly args: string[];
}

const NO_TEST = /no test specified/i;

/**
 * Pasos para verificar un proyecto Node: instalar dependencias si faltan y
 * correr `test`. Devuelve [] si no hay suite (no es un proyecto Node o no
 * define tests).
 */
export function detectVerifySteps(dir: string): Step[] {
  const manifest = join(dir, 'package.json');
  if (!existsSync(manifest)) return [];

  let pkg: {
    scripts?: Record<string, string>;
    dependencies?: object;
    devDependencies?: object;
  };
  try {
    pkg = JSON.parse(readFileSync(manifest, 'utf8')) as typeof pkg;
  } catch {
    return [
      {
        command: 'node',
        args: [
          '-e',
          'JSON.parse(require("fs").readFileSync("package.json","utf8"))',
        ],
      },
    ];
  }
  const test = pkg.scripts?.test;
  if (!test || NO_TEST.test(test)) return [];

  const usesPnpm = existsSync(join(dir, 'pnpm-lock.yaml'));
  const manager = usesPnpm ? 'pnpm' : 'npm';
  const hasDeps =
    Object.keys(pkg.dependencies ?? {}).length +
      Object.keys(pkg.devDependencies ?? {}).length >
    0;

  const steps: Step[] = [];
  if (hasDeps) {
    steps.push(
      usesPnpm
        ? { command: 'pnpm', args: ['install', '--frozen-lockfile=false'] }
        : existsSync(join(dir, 'package-lock.json'))
          ? { command: 'npm', args: ['ci', '--no-audit', '--no-fund'] }
          : { command: 'npm', args: ['install', '--no-audit', '--no-fund'] },
    );
  }
  steps.push({ command: manager, args: ['test'] });
  return steps;
}

export async function verifyProject(
  dir: string,
  options: {
    timeoutMs?: number;
    signal?: AbortSignal;
    env?: Record<string, string>;
  } = {},
): Promise<VerifyResult> {
  const steps = detectVerifySteps(dir);
  if (steps.length === 0) {
    return { ran: false, ok: true, command: null, output: '' };
  }

  let output = '';
  for (const step of steps) {
    const label = `${step.command} ${step.args.join(' ')}`;
    const result = await runStep(
      dir,
      step,
      options.timeoutMs ?? 10 * 60_000,
      options.signal,
      options.env,
    );
    output += `$ ${label}\n${result.output}\n`;
    if (!result.ok) {
      return { ran: true, ok: false, command: label, output: tail(output) };
    }
  }
  return {
    ran: true,
    ok: true,
    command: steps.map((s) => `${s.command} ${s.args.join(' ')}`).join(' && '),
    output: tail(output),
  };
}

function runStep(
  cwd: string,
  step: Step,
  timeoutMs: number,
  signal?: AbortSignal,
  extraEnv: Record<string, string> = {},
): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(step.command, step.args, {
      cwd,
      shell: process.platform === 'win32',
      windowsHide: true,
      env: {
        ...process.env,
        ...extraEnv,
        CI: 'true',
        FORCE_COLOR: '0',
        NO_COLOR: '1',
      },
    });
    let output = '';
    const append = (chunk: Buffer) => {
      output = (output + chunk.toString('utf8')).slice(-200_000);
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);

    const kill = () => {
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
          windowsHide: true,
        });
      } else {
        child.kill('SIGKILL');
      }
    };
    const timer = setTimeout(() => {
      output += `\n[verify] tiempo agotado (${timeoutMs} ms)`;
      kill();
    }, timeoutMs);
    signal?.addEventListener('abort', kill, { once: true });

    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ ok: false, output: `${output}\n${error.message}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, output });
    });
  });
}

function tail(text: string, lines = 60): string {
  return text.trimEnd().split(/\r?\n/).slice(-lines).join('\n');
}
