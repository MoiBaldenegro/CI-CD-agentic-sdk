import { Injectable, Logger } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { AGENT_WORK_ROOT } from '../../../../../global/agent.config';
import { factoryGitIdentity, ghExecutable, ghGitEnv } from './gh-git-env';

export interface RepositoryTarget {
  readonly owner: string;
  readonly name: string;
  readonly baseBranch: string;
}

export interface PreparedRepository {
  readonly directory: string;
  readonly url: string;
  readonly created: boolean;
  readonly baseBranch: string;
  /** HEAD antes de que trabaje el agente (null si el repo está vacío). */
  readonly startSha: string | null;
}

export interface PublishResult {
  readonly pushed: boolean;
  readonly commitSha: string | null;
  readonly branch: string | null;
  /** El agente trabajó en otra rama y se integró a la rama base. */
  readonly mergedFrom: string | null;
  /** Autores de commits de esta tarea que no son la identidad de la fábrica. */
  readonly foreignAuthors: string[];
}

const COMMAND_TIMEOUT_MS = 5 * 60 * 1_000;

/**
 * Crea/clona repos de GitHub con la sesión de `gh` de la máquina
 * y publica lo que el agente deje pendiente en el clon.
 */
@Injectable()
export class GhCliRepositoryWorkspace {
  private readonly logger = new Logger(GhCliRepositoryWorkspace.name);
  private readonly gh = ghExecutable();

  async prepare(
    repo: RepositoryTarget,
    options: { description: string; visibility: 'private' | 'public' },
  ): Promise<PreparedRepository> {
    assertSafeSegment('owner', repo.owner);
    assertSafeSegment('name', repo.name);

    const fullName = `${repo.owner}/${repo.name}`;
    const directory = join(AGENT_WORK_ROOT, 'repos', repo.owner, repo.name);

    let url = await this.findRepository(fullName);
    let created = false;

    if (url === null) {
      this.logger.log(`Creando repo ${fullName} (${options.visibility})`);
      const output = await this.run(this.gh, [
        'repo',
        'create',
        fullName,
        `--${options.visibility}`,
        '--description',
        options.description.slice(0, 350),
      ]);
      url =
        output.trim().split(/\r?\n/).pop() ?? `https://github.com/${fullName}`;
      created = true;
    } else {
      this.logger.log(`Repo ${fullName} ya existe: ${url}`);
    }

    await this.syncClone(fullName, directory, repo.baseBranch);
    const startSha = await this.headSha(directory);

    return {
      directory,
      url,
      created,
      baseBranch: repo.baseBranch,
      startSha,
    };
  }

  /**
   * Red de seguridad tras el agente. Todo termina en la rama base:
   * 1. commitea lo que haya quedado sin commit,
   * 2. si el agente trabajó en otra rama, la mergea a la rama base,
   * 3. hace push de la rama base si origin no la tiene al día,
   * 4. reporta commits de la tarea firmados con otra identidad.
   */
  async publish(
    prepared: PreparedRepository,
    message: string,
  ): Promise<PublishResult> {
    const { directory, baseBranch } = prepared;

    await this.git(directory, ['add', '-A']);
    const status = await this.git(directory, ['status', '--porcelain']);
    if (status.trim().length > 0) {
      await this.git(directory, ['commit', '-m', message]);
    }

    if ((await this.headSha(directory)) === null) {
      this.logger.warn(`Sin cambios para publicar en ${directory}`);
      return {
        pushed: false,
        commitSha: null,
        branch: null,
        mergedFrom: null,
        foreignAuthors: [],
      };
    }

    const current = (
      await this.git(directory, ['rev-parse', '--abbrev-ref', 'HEAD'])
    ).trim();
    let mergedFrom: string | null = null;

    if (current !== baseBranch) {
      this.logger.warn(
        `El agente dejó la rama ${current}; se integra a ${baseBranch}`,
      );
      const baseExists = await this.git(directory, [
        'rev-parse',
        '--verify',
        `refs/heads/${baseBranch}`,
      ])
        .then(() => true)
        .catch(() => false);

      if (baseExists) {
        await this.git(directory, ['checkout', baseBranch]);
        await this.git(directory, ['merge', '--no-edit', current]);
      } else {
        // Repo vacío: la rama base aún no existe; nace desde el trabajo hecho.
        await this.git(directory, ['checkout', '-B', baseBranch]);
      }
      mergedFrom = current;
    }

    const commitSha = (await this.git(directory, ['rev-parse', 'HEAD'])).trim();

    await this.git(directory, ['fetch', 'origin']);
    const remoteSha = await this.git(directory, [
      'rev-parse',
      '--verify',
      `origin/${baseBranch}`,
    ])
      .then((sha) => sha.trim())
      .catch(() => null);

    if (remoteSha !== commitSha) {
      await this.git(directory, ['push', '-u', 'origin', baseBranch]);
      this.logger.log(`Push a ${baseBranch} commit=${commitSha}`);
    } else {
      this.logger.log(`Rama ${baseBranch} ya publicada commit=${commitSha}`);
    }

    return {
      pushed: true,
      commitSha,
      branch: baseBranch,
      mergedFrom,
      foreignAuthors: await this.foreignAuthors(directory, prepared.startSha),
    };
  }

  private async headSha(directory: string): Promise<string | null> {
    return this.git(directory, ['rev-parse', '--verify', 'HEAD'])
      .then((sha) => sha.trim())
      .catch(() => null);
  }

  private async foreignAuthors(
    directory: string,
    startSha: string | null,
  ): Promise<string[]> {
    const identity = factoryGitIdentity();
    if (identity === null) {
      return [];
    }

    const range = startSha ? [`${startSha}..HEAD`] : ['HEAD'];
    const output = await this.git(directory, [
      'log',
      '--format=%an <%ae>|%ce',
      ...range,
    ]);

    const foreign = new Set<string>();
    for (const line of output.split(/\r?\n/)) {
      const [author, committerEmail] = line.split('|');
      if (!author) continue;
      const authorEmail = /<([^>]*)>/.exec(author)?.[1] ?? '';
      if (
        authorEmail.toLowerCase() !== identity.email.toLowerCase() ||
        (committerEmail ?? '').toLowerCase() !== identity.email.toLowerCase()
      ) {
        foreign.add(author);
      }
    }

    return [...foreign];
  }

  private async findRepository(fullName: string): Promise<string | null> {
    try {
      const output = await this.run(this.gh, [
        'repo',
        'view',
        fullName,
        '--json',
        'url',
        '-q',
        '.url',
      ]);
      return output.trim();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (/could not resolve|not found/i.test(message)) {
        return null;
      }
      throw error;
    }
  }

  private async syncClone(
    fullName: string,
    directory: string,
    baseBranch: string,
  ): Promise<void> {
    if (!existsSync(join(directory, '.git'))) {
      await mkdir(dirname(directory), { recursive: true });
      this.logger.log(`Clonando ${fullName} en ${directory}`);
      await this.git(dirname(directory), [
        'clone',
        `https://github.com/${fullName}.git`,
        directory,
      ]);
    } else {
      await this.git(directory, ['fetch', 'origin']);
    }

    const remoteHead = await this.git(directory, [
      'ls-remote',
      '--heads',
      'origin',
      baseBranch,
    ]);

    if (remoteHead.trim().length > 0) {
      // El clon es de la fábrica: se descarta cualquier resto local
      // de una ejecución anterior y se parte de origin/<baseBranch>.
      await this.git(directory, [
        'checkout',
        '-f',
        '-B',
        baseBranch,
        `origin/${baseBranch}`,
      ]);
    } else {
      // Repo vacío (recién creado): rama sin commits todavía.
      await this.git(directory, ['checkout', '-f', '-B', baseBranch]);
    }

    // Borra archivos sin seguimiento que dejó una tarea anterior (fallida
    // o bloqueada), para que no se cuelen en el commit de esta tarea.
    await this.git(directory, ['clean', '-fd']);
  }

  private git(cwd: string, args: string[]): Promise<string> {
    return this.run('git', args, cwd);
  }

  private run(command: string, args: string[], cwd?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile(
        command,
        args,
        {
          cwd,
          windowsHide: true,
          timeout: COMMAND_TIMEOUT_MS,
          maxBuffer: 10 * 1024 * 1024,
          // Credenciales vía `gh`; no toca la config global de git.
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
    });
  }
}

function assertSafeSegment(field: string, value: string): void {
  if (!/^[A-Za-z0-9._-]+$/.test(value) || /^\.+$/.test(value)) {
    throw new Error(`repository.${field} inválido: "${value}"`);
  }
}
