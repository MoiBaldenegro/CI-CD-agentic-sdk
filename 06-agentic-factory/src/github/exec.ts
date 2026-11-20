import { execFile, execFileSync } from 'node:child_process';

const COMMAND_TIMEOUT_MS = 5 * 60 * 1_000;

/** Ejecutable de GitHub CLI (override con GH_BIN). */
export function ghExecutable(): string {
  return process.env.GH_BIN?.trim() || 'gh';
}

export interface GitIdentity {
  readonly name: string;
  readonly email: string;
}

let cachedIdentity: GitIdentity | null | undefined;

/**
 * Identidad con la que se firman todos los commits de la fábrica:
 * FACTORY_GIT_NAME/EMAIL o, si no están, la identidad global de git.
 */
export function factoryGitIdentity(): GitIdentity | null {
  if (cachedIdentity !== undefined) {
    return cachedIdentity;
  }
  const name =
    process.env.FACTORY_GIT_NAME?.trim() || readGlobalGitConfig('user.name');
  const email =
    process.env.FACTORY_GIT_EMAIL?.trim() || readGlobalGitConfig('user.email');
  cachedIdentity = name && email ? { name, email } : null;
  return cachedIdentity;
}

/** Solo para tests. */
export function resetGitIdentityCache(): void {
  cachedIdentity = undefined;
}

function readGlobalGitConfig(key: string): string {
  try {
    return execFileSync('git', ['config', '--global', key], {
      encoding: 'utf8',
      windowsHide: true,
    }).trim();
  } catch {
    return '';
  }
}

/**
 * Entorno para git/gh: credenciales vía la sesión de `gh` (sin tocar la config
 * global), identidad fija (GIT_AUTHOR_* y GIT_COMMITTER_* mandan sobre
 * `-c user.name`) y sin prompts interactivos.
 */
export function ghGitEnv(): NodeJS.ProcessEnv {
  const gh = ghExecutable().replace(/\\/g, '/');
  const identity = factoryGitIdentity();

  return {
    GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: 'credential.helper',
    GIT_CONFIG_VALUE_0: '',
    GIT_CONFIG_KEY_1: 'credential.helper',
    GIT_CONFIG_VALUE_1: `!"${gh}" auth git-credential`,
    GIT_TERMINAL_PROMPT: '0',
    GH_PROMPT_DISABLED: '1',
    ...(identity
      ? {
          GIT_AUTHOR_NAME: identity.name,
          GIT_AUTHOR_EMAIL: identity.email,
          GIT_COMMITTER_NAME: identity.name,
          GIT_COMMITTER_EMAIL: identity.email,
        }
      : {}),
  };
}

/** Ejecuta un comando con el entorno de git/gh y devuelve stdout. */
export function run(
  command: string,
  args: readonly string[],
  options: { cwd?: string; input?: string } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      command,
      [...args],
      {
        cwd: options.cwd,
        windowsHide: true,
        timeout: COMMAND_TIMEOUT_MS,
        maxBuffer: 20 * 1024 * 1024,
        env: { ...process.env, ...ghGitEnv() },
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(
            new Error(
              `${command} ${args.join(' ')} falló: ${stderr.trim() || error.message}`,
            ),
          );
          return;
        }
        resolve(stdout);
      },
    );
    if (options.input !== undefined) {
      child.stdin?.end(options.input);
    }
  });
}

export function assertSafeSegment(field: string, value: string): void {
  if (!/^[A-Za-z0-9._-]+$/.test(value) || /^\.+$/.test(value)) {
    throw new Error(`${field} inválido: "${value}"`);
  }
}
