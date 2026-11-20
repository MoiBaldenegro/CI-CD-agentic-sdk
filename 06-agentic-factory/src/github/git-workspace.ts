import { Injectable, Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  assertSafeSegment,
  factoryGitIdentity,
  ghExecutable,
  run,
} from './exec';

export interface RepoRef {
  readonly owner: string;
  readonly name: string;
}

export interface PublishResult {
  /** Commit publicado en la rama base (null si no hubo nada que publicar). */
  readonly commitSha: string | null;
  /** Hubo cambios del agente en esta corrida. */
  readonly changed: boolean;
  /** Autores de commits de la corrida que no son la identidad de la fábrica. */
  readonly foreignAuthors: string[];
}

/** Repos de GitHub con la sesión de `gh` de la máquina. */
@Injectable()
export class GitWorkspace {
  private readonly logger = new Logger(GitWorkspace.name);

  /** Crea el repo si no existe. Devuelve su URL. */
  async ensureRepository(
    repo: RepoRef,
    options: { visibility: 'private' | 'public'; description: string },
  ): Promise<{ url: string; created: boolean }> {
    assertSafeSegment('owner', repo.owner);
    assertSafeSegment('repo', repo.name);
    const fullName = `${repo.owner}/${repo.name}`;

    const existing = await run(ghExecutable(), [
      'repo',
      'view',
      fullName,
      '--json',
      'url',
      '-q',
      '.url',
    ])
      .then((url) => url.trim())
      .catch((error: Error) => {
        if (/could not resolve|not found/i.test(error.message)) {
          return null;
        }
        throw error;
      });

    if (existing) {
      return { url: existing, created: false };
    }

    this.logger.log(`Creando repo ${fullName} (${options.visibility})`);
    const output = await run(ghExecutable(), [
      'repo',
      'create',
      fullName,
      `--${options.visibility}`,
      '--description',
      options.description.slice(0, 350),
    ]);
    return {
      url: output.trim().split(/\r?\n/).pop() || `https://github.com/${fullName}`,
      created: true,
    };
  }

  /**
   * Deja el clon idéntico a origin/<base>: clona si falta, si no fetch +
   * checkout forzado + clean. El clon es de la fábrica; lo local se descarta.
   */
  async sync(
    directory: string,
    remoteUrl: string,
    baseBranch: string,
  ): Promise<void> {
    if (!existsSync(join(directory, '.git'))) {
      await mkdir(dirname(directory), { recursive: true });
      await run('git', ['clone', remoteUrl, directory], {
        cwd: dirname(directory),
      });
    } else {
      await this.git(directory, ['fetch', 'origin']);
    }

    const remoteHead = await this.git(directory, [
      'ls-remote',
      '--heads',
      'origin',
      baseBranch,
    ]);

    if (remoteHead.trim()) {
      await this.git(directory, [
        'checkout',
        '-f',
        '-B',
        baseBranch,
        `origin/${baseBranch}`,
      ]);
    } else {
      await this.git(directory, ['checkout', '-f', '-B', baseBranch]);
    }
    await this.git(directory, ['clean', '-fd']);
  }

  async headSha(directory: string): Promise<string | null> {
    return this.git(directory, ['rev-parse', '--verify', 'HEAD'])
      .then((sha) => sha.trim())
      .catch(() => null);
  }

  /**
   * Publica en la rama base todo lo que dejó el agente: commitea lo
   * pendiente, integra otra rama si la usó y hace push.
   */
  async publish(
    directory: string,
    baseBranch: string,
    message: string,
    startSha: string | null,
  ): Promise<PublishResult> {
    await this.git(directory, ['add', '-A']);
    if ((await this.git(directory, ['status', '--porcelain'])).trim()) {
      await this.git(directory, ['commit', '-m', message]);
    }

    const head = await this.headSha(directory);
    if (head === null) {
      return { commitSha: null, changed: false, foreignAuthors: [] };
    }

    const current = (
      await this.git(directory, ['rev-parse', '--abbrev-ref', 'HEAD'])
    ).trim();
    if (current !== baseBranch) {
      this.logger.warn(`El agente dejó la rama ${current}; se integra a ${baseBranch}`);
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
        await this.git(directory, ['checkout', '-B', baseBranch]);
      }
    }

    const commitSha = (await this.git(directory, ['rev-parse', 'HEAD'])).trim();
    const changed = commitSha !== startSha;

    if (changed) {
      await this.git(directory, ['push', '-u', 'origin', baseBranch]);
      this.logger.log(`Push a ${baseBranch} ${commitSha.slice(0, 7)}`);
    }

    return {
      commitSha: changed ? commitSha : null,
      changed,
      foreignAuthors: changed
        ? await this.foreignAuthors(directory, startSha)
        : [],
    };
  }

  private async foreignAuthors(
    directory: string,
    startSha: string | null,
  ): Promise<string[]> {
    const identity = factoryGitIdentity();
    if (identity === null) {
      return [];
    }
    const output = await this.git(directory, [
      'log',
      '--format=%an <%ae>|%ce',
      ...(startSha ? [`${startSha}..HEAD`] : ['HEAD']),
    ]);
    const expected = identity.email.toLowerCase();
    const foreign = new Set<string>();
    for (const line of output.split(/\r?\n/)) {
      const [author, committerEmail = ''] = line.split('|');
      if (!author) continue;
      const authorEmail = /<([^>]*)>/.exec(author)?.[1] ?? '';
      if (
        authorEmail.toLowerCase() !== expected ||
        committerEmail.toLowerCase() !== expected
      ) {
        foreign.add(author);
      }
    }
    return [...foreign];
  }

  private git(cwd: string, args: string[]): Promise<string> {
    return run('git', args, { cwd });
  }
}
