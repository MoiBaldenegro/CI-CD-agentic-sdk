import { Logger } from '@nestjs/common';
import type { PublishResult, RepositoryHost, RepositoryRef } from 'lib/factory';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { factoryGitIdentity, ghExecutable, run } from './gh-exec';
import { scanDiff } from './secret-scan';

/** Hash del árbol vacío de git: base para comparar un repo sin commits previos. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** Repos de GitHub y clones locales, con la sesión de `gh` de la máquina. */
export class GhCliRepositoryHost implements RepositoryHost {
  private readonly logger = new Logger(GhCliRepositoryHost.name);
  private ownerCache: string | null = null;

  /** remoteUrl: de dónde clonar (en tests, un repo bare local). */
  constructor(
    private readonly remoteUrl: (repo: RepositoryRef) => string = (repo) =>
      repo.cloneUrl,
  ) {}

  /** GITHUB_OWNER o el usuario de la sesión de `gh`. */
  async defaultOwner(): Promise<string> {
    const configured = process.env.GITHUB_OWNER?.trim();
    if (configured) return configured;
    if (this.ownerCache === null) {
      this.ownerCache = (
        await run(ghExecutable(), ['api', 'user', '-q', '.login']).catch(
          () => '',
        )
      ).trim();
    }
    return this.ownerCache;
  }

  /** Crea el repo si no existe. Devuelve su URL. */
  async ensureRepository(
    repo: RepositoryRef,
    options: { visibility: 'private' | 'public'; description: string },
  ): Promise<{ url: string; created: boolean }> {
    const fullName = repo.fullName;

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
      url:
        output.trim().split(/\r?\n/).pop() || `https://github.com/${fullName}`,
      created: true,
    };
  }

  /**
   * Deja el clon idéntico a origin/<base>: clona si falta, si no fetch +
   * checkout forzado + clean. El clon es de la fábrica; lo local se descarta.
   */
  async sync(directory: string, repo: RepositoryRef): Promise<void> {
    const baseBranch = repo.baseBranch;
    if (!existsSync(join(directory, '.git'))) {
      await mkdir(dirname(directory), { recursive: true });
      await run('git', ['clone', this.remoteUrl(repo), directory], {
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
    repo: RepositoryRef,
    message: string,
    startSha: string | null,
    knownSecrets: readonly string[] = [],
  ): Promise<PublishResult> {
    const baseBranch = repo.baseBranch;
    await this.git(directory, ['add', '-A']);
    if ((await this.git(directory, ['status', '--porcelain'])).trim()) {
      await this.git(directory, ['commit', '-m', message]);
    }

    const head = await this.headSha(directory);
    if (head === null) {
      return {
        commitSha: null,
        changed: false,
        foreignAuthors: [],
        secrets: [],
      };
    }

    const current = (
      await this.git(directory, ['rev-parse', '--abbrev-ref', 'HEAD'])
    ).trim();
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
        await this.git(directory, ['checkout', '-B', baseBranch]);
      }
    }

    const commitSha = (await this.git(directory, ['rev-parse', 'HEAD'])).trim();
    const changed = commitSha !== startSha;

    if (!changed) {
      return {
        commitSha: null,
        changed: false,
        foreignAuthors: [],
        secrets: [],
      };
    }

    // Escaneo de secretos antes de publicar: si hay, no se hace push
    // (la próxima sincronización descarta el commit local).
    const diff = await this.git(directory, [
      'diff',
      '--no-color',
      '--unified=0',
      startSha ?? EMPTY_TREE,
      'HEAD',
    ]);
    const secrets = scanDiff(diff, knownSecrets);
    if (secrets.length > 0) {
      this.logger.warn(
        `Push bloqueado: posibles secretos en ${secrets.map((s) => `${s.file} (${s.kind})`).join(', ')}`,
      );
      return { commitSha: null, changed: true, foreignAuthors: [], secrets };
    }

    await this.git(directory, ['push', '-u', 'origin', baseBranch]);
    this.logger.log(`Push a ${baseBranch} ${commitSha.slice(0, 7)}`);

    return {
      commitSha,
      changed,
      foreignAuthors: await this.foreignAuthors(directory, startSha),
      secrets: [],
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
