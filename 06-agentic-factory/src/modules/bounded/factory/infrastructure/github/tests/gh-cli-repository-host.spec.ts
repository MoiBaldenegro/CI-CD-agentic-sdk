import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RepositoryRef } from 'lib/factory';
import { ensureIgnored } from '../../workspace/fs-project-workspace';
import { resetGitIdentityCache } from '../gh-exec';
import { GhCliRepositoryHost } from '../gh-cli-repository-host';

const REPO = RepositoryRef.from('o', 'demo', 'main');

/** GhCliRepositoryHost contra un repo bare local (sin GitHub). */
describe('GhCliRepositoryHost', () => {
  let root: string;
  let remote: string;
  const git = new GhCliRepositoryHost(() => remote);
  const env = { ...process.env };

  const gitIn = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      env: { ...process.env },
    }).trim();

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'factory-git-'));
    remote = join(root, 'remote.git');
    execFileSync('git', ['init', '--bare', '-b', 'main', remote]);
    process.env.FACTORY_GIT_NAME = 'Fabrica Test';
    process.env.FACTORY_GIT_EMAIL = 'fabrica@test.local';
    resetGitIdentityCache();
  });

  afterEach(() => {
    process.env = { ...env };
    resetGitIdentityCache();
    rmSync(root, { recursive: true, force: true });
  });

  it('clona un repo vacío, publica y vuelve a sincronizar descartando restos', async () => {
    const dir = join(root, 'clone');
    await git.sync(dir, REPO);
    expect(await git.headSha(dir)).toBeNull();

    writeFileSync(join(dir, 'a.txt'), 'hola');
    const first = await git.publish(dir, REPO, 'primer commit', null);
    expect(first.changed).toBe(true);
    expect(first.commitSha).toMatch(/^[0-9a-f]{40}$/);
    expect(first.foreignAuthors).toEqual([]);
    expect(gitIn(remote, 'rev-parse', 'main')).toBe(first.commitSha);
    expect(gitIn(remote, 'log', '-1', '--format=%an <%ae>')).toBe(
      'Fabrica Test <fabrica@test.local>',
    );

    // Restos de una corrida fallida: se descartan al sincronizar.
    writeFileSync(join(dir, 'a.txt'), 'basura');
    writeFileSync(join(dir, 'b.txt'), 'basura');
    await git.sync(dir, REPO);
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('hola');
    expect(existsSync(join(dir, 'b.txt'))).toBe(false);
  });

  it('sin cambios no hace commit ni push', async () => {
    const dir = join(root, 'clone');
    await git.sync(dir, REPO);
    writeFileSync(join(dir, 'a.txt'), 'hola');
    const first = await git.publish(dir, REPO, 'c1', null);

    const again = await git.publish(dir, REPO, 'c2', first.commitSha);
    expect(again).toEqual({
      commitSha: null,
      changed: false,
      foreignAuthors: [],
      secrets: [],
    });
  });

  it('integra a main si el agente cambió de rama y detecta autores ajenos', async () => {
    const dir = join(root, 'clone');
    await git.sync(dir, REPO);
    writeFileSync(join(dir, 'a.txt'), 'hola');
    const first = await git.publish(dir, REPO, 'c1', null);

    gitIn(dir, 'checkout', '-b', 'feature');
    writeFileSync(join(dir, 'c.txt'), 'x');
    gitIn(dir, 'add', '-A');
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Otro',
        '-c',
        'user.email=otro@x.dev',
        'commit',
        '-m',
        'ajeno',
      ],
      {
        cwd: dir,
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Otro',
          GIT_AUTHOR_EMAIL: 'otro@x.dev',
          GIT_COMMITTER_NAME: 'Otro',
          GIT_COMMITTER_EMAIL: 'otro@x.dev',
        },
      },
    );

    const result = await git.publish(dir, REPO, 'c2', first.commitSha);
    expect(result.changed).toBe(true);
    expect(gitIn(dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
    expect(gitIn(remote, 'rev-parse', 'main')).toBe(result.commitSha);
    expect(result.foreignAuthors).toEqual(['Otro <otro@x.dev>']);
  });

  it('bloquea el push si el diff trae un secreto', async () => {
    const dir = join(root, 'clone');
    await git.sync(dir, REPO);
    writeFileSync(join(dir, 'a.txt'), 'hola');
    const first = await git.publish(dir, REPO, 'c1', null);

    writeFileSync(
      join(dir, 'config.js'),
      'const token = "super-secreto-123";\n',
    );
    const result = await git.publish(dir, REPO, 'c2', first.commitSha, [
      'super-secreto-123',
    ]);
    expect(result.commitSha).toBeNull();
    expect(result.secrets).toEqual([
      { file: 'config.js', kind: 'Valor de .env' },
    ]);
    expect(gitIn(remote, 'rev-parse', 'main')).toBe(first.commitSha);
  });

  it('ensureIgnored agrega la línea una sola vez', async () => {
    const dir = join(root, 'x');
    execFileSync('git', ['init', dir]);
    writeFileSync(join(dir, '.gitignore'), 'node_modules/');
    await ensureIgnored(dir, '.factory/outbox/');
    await ensureIgnored(dir, '.factory/outbox/');
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe(
      'node_modules/\n.factory/outbox/\n',
    );
  });
});
