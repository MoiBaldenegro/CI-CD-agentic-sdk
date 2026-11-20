import { spawn } from 'node:child_process';

export interface CliProcessOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  /** Texto que se escribe en stdin (luego se cierra). */
  readonly stdin?: string;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
  /** Cada línea JSON de stdout, en orden. */
  readonly onJson: (line: Record<string, unknown>) => void;
}

export interface CliProcessResult {
  readonly exitCode: number | null;
  readonly timedOut: boolean;
  readonly aborted: boolean;
  /** stderr + líneas de stdout que no eran JSON (recortado). */
  readonly diagnostics: string;
}

const MAX_DIAGNOSTICS = 8_000;

/** Lanza un CLI que escribe JSON por líneas (JSONL) y lo entrega en vivo. */
export function runJsonlProcess(
  options: CliProcessOptions,
): Promise<CliProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(options.command, [...options.args], {
      cwd: options.cwd,
      env: options.env,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let buffer = '';
    let diagnostics = '';
    let timedOut = false;
    let aborted = false;

    const note = (text: string) => {
      if (diagnostics.length < MAX_DIAGNOSTICS) {
        diagnostics = (diagnostics + text).slice(0, MAX_DIAGNOSTICS);
      }
    };

    const handleLine = (raw: string) => {
      const line = raw.trim();
      if (!line) {
        return;
      }
      try {
        const parsed: unknown = JSON.parse(line);
        if (parsed !== null && typeof parsed === 'object') {
          options.onJson(parsed as Record<string, unknown>);
          return;
        }
      } catch {
        // No es JSON: se guarda como diagnóstico.
      }
      note(`${line}\n`);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child.pid);
    }, options.timeoutMs);

    const onAbort = () => {
      aborted = true;
      killTree(child.pid);
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      buffer += chunk;
      let index = buffer.indexOf('\n');
      while (index !== -1) {
        handleLine(buffer.slice(0, index));
        buffer = buffer.slice(index + 1);
        index = buffer.indexOf('\n');
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => note(chunk));

    child.on('error', (error) => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      reject(error);
    });

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      handleLine(buffer);
      resolve({ exitCode, timedOut, aborted, diagnostics: diagnostics.trim() });
    });

    child.stdin.on('error', () => undefined);
    child.stdin.end(options.stdin ?? '');
  });
}

function killTree(pid: number | undefined): void {
  if (pid === undefined) {
    return;
  }

  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    }).on('error', () => undefined);
    return;
  }

  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // Ya terminó.
  }
}
