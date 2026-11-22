import { execFileSync } from 'node:child_process';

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
 * Identidad con la que se firman TODOS los commits de la fábrica
 * (los de la API y los del agente). FACTORY_GIT_NAME/EMAIL o, si no
 * están, la identidad global de git de esta máquina.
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
 * Variables de entorno para git/gh:
 * - credenciales vía la sesión de `gh` (sin tocar la config global),
 * - identidad fija: GIT_AUTHOR_* y GIT_COMMITTER_* mandan sobre
 *   `git -c user.name=...`, así el agente no puede firmar con otro nombre,
 * - sin prompts interactivos (se colgarían).
 * Usa GIT_CONFIG_COUNT (git >= 2.31).
 */
export function ghGitEnv(): NodeJS.ProcessEnv {
  const gh = ghExecutable().replace(/\\/g, '/');
  const identity = factoryGitIdentity();

  return {
    GIT_CONFIG_COUNT: '2',
    // Valor vacío: limpia los helpers previos (p. ej. Git Credential Manager).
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
