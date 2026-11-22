import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.FACTORY_GIT_NAME = 'Fabrica Test';
process.env.FACTORY_GIT_EMAIL = 'fabrica@test.local';

import { ghGitEnv } from '../gh-git-env';
import {
  GhCliRepositoryWorkspace,
  type PreparedRepository,
} from '../gh-cli-repository-workspace';

function git(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  }).trim();
}

describe('GhCliRepositoryWorkspace.publish (git real, remoto local)', () => {
  let root: string;
  let clone: string;
  let prepared: PreparedRepository;
  const workspace = new GhCliRepositoryWorkspace();

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'factory-ws-'));
    const origin = join(root, 'origin.git');
    clone = join(root, 'clone');
    git(root, ['init', '--bare', '-b', 'main', origin]);
    git(root, ['clone', origin, clone]);
    git(clone, ['checkout', '-B', 'main']);
    writeFileSync(join(clone, 'README.md'), '# inicial\n');
    git(clone, ['add', '-A']);
    git(clone, ['commit', '-m', 'inicial'], ghGitEnv());
    git(clone, ['push', '-u', 'origin', 'main']);

    prepared = {
      directory: clone,
      url: 'local',
      created: false,
      baseBranch: 'main',
      startSha: git(clone, ['rev-parse', 'HEAD']),
    };
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('la identidad de la fábrica manda sobre git -c user.name', () => {
    writeFileSync(join(clone, 'a.txt'), 'a');
    git(clone, ['add', '-A']);
    git(
      clone,
      [
        '-c',
        'user.name=factory-agent',
        '-c',
        'user.email=factory-agent@users.noreply.github.com',
        'commit',
        '-m',
        'agente',
      ],
      ghGitEnv(),
    );
    expect(git(clone, ['log', '-1', '--format=%an <%ae>'])).toBe(
      'Fabrica Test <fabrica@test.local>',
    );
  });

  it('commitea lo pendiente y hace push a main', async () => {
    writeFileSync(join(clone, 'nuevo.txt'), 'x');
    const result = await workspace.publish(prepared, 'cambio');

    expect(result).toMatchObject({
      pushed: true,
      branch: 'main',
      mergedFrom: null,
      foreignAuthors: [],
    });
    expect(git(clone, ['rev-parse', 'origin/main'])).toBe(result.commitSha);
  });

  it('integra a main el trabajo hecho en otra rama', async () => {
    git(clone, ['checkout', '-b', 'agent/feature']);
    writeFileSync(join(clone, 'feature.txt'), 'f');
    git(clone, ['add', '-A']);
    git(clone, ['commit', '-m', 'feature'], ghGitEnv());

    const result = await workspace.publish(prepared, 'cambio');

    expect(result).toMatchObject({
      pushed: true,
      branch: 'main',
      mergedFrom: 'agent/feature',
    });
    expect(git(clone, ['show', 'origin/main:feature.txt'])).toBe('f');
  });

  it('detecta commits firmados con otra identidad (--author)', async () => {
    writeFileSync(join(clone, 'b.txt'), 'b');
    git(clone, ['add', '-A']);
    git(
      clone,
      [
        'commit',
        '--author',
        'factory-agent <factory-agent@users.noreply.github.com>',
        '-m',
        'falso',
      ],
      ghGitEnv(),
    );

    const result = await workspace.publish(prepared, 'cambio');

    expect(result.foreignAuthors).toEqual([
      'factory-agent <factory-agent@users.noreply.github.com>',
    ]);
  });
});
