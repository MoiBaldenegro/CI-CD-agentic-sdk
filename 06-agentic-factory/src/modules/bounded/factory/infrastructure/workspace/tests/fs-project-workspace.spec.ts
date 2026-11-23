import {
  HANDOFF_FILE,
  MEMORY_FILE,
  PROJECT_FILE,
  RESULT_FILE,
} from 'lib/factory';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { AGENT_WORK_ROOT } from '../../../../../../global/agent.config';
import { FsProjectWorkspace, resolveInside } from '../fs-project-workspace';

describe('resolveInside', () => {
  it('resuelve rutas dentro de work-directory', () => {
    expect(resolveInside('mi-proyecto')).toBe(
      resolve(AGENT_WORK_ROOT, 'mi-proyecto'),
    );
  });

  it.each(['..', '../otro', '../../etc', resolve('/'), '.', ''])(
    'rechaza %p',
    (path) => {
      expect(() => resolveInside(path)).toThrow(/fuera de/);
    },
  );
});

describe('FsProjectWorkspace', () => {
  let root: string;
  let workspace: FsProjectWorkspace;
  const file = (path: string) => readFileSync(join(root, 'app', path), 'utf8');

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'factory-ws-'));
    workspace = new FsProjectWorkspace(root);
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('prepara memoria, handoff, .gitignore y project.yml sin pisar la memoria', async () => {
    expect(await workspace.isEmpty('app')).toBe(true);
    await workspace.prepare('app', { name: 'Café Aurora', phase: 'planning' });

    expect(file(MEMORY_FILE)).toContain('# Memoria de Café Aurora');
    expect(file(HANDOFF_FILE)).toContain('# Handoff');
    expect(file('.gitignore')).toContain('.factory/outbox/\n.env\n');
    expect(await workspace.readPhase('app')).toBe('planning');
    expect(await workspace.isEmpty('app')).toBe(false);

    writeFileSync(join(root, 'app', MEMORY_FILE), 'mío');
    await workspace.prepare('app', { name: 'x', phase: 'building' });
    expect(file(MEMORY_FILE)).toBe('mío');
    expect(file(PROJECT_FILE)).toContain('phase: building');
    expect(file('.gitignore').match(/\.env\n/g)).toHaveLength(1);
  });

  it('secretos: escribe, reemplaza y borra en .env ignorado por git', async () => {
    await workspace.writeSecret('app', 'API_TOKEN', 'abc 123');
    await workspace.writeSecret('app', 'OTRO', 'x');
    await workspace.writeSecret('app', 'API_TOKEN', 'nuevo');
    expect([...(await workspace.readSecrets('app')).entries()]).toEqual([
      ['OTRO', 'x'],
      ['API_TOKEN', 'nuevo'],
    ]);

    await workspace.writeSecret('app', 'OTRO', null);
    expect([...(await workspace.readSecrets('app')).keys()]).toEqual([
      'API_TOKEN',
    ]);
    expect(file('.gitignore')).toContain('.env\n');
    await expect(
      workspace.writeSecret('app', 'mal nombre', 'x'),
    ).rejects.toThrow();
    await expect(workspace.writeSecret('app', 'OK', 'a\nb')).rejects.toThrow();
  });

  it('takeResult lee y borra el resultado del agente', async () => {
    const path = join(root, 'app', RESULT_FILE);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, '{"status":"done"}');

    expect(await workspace.takeResult('app')).toBe('{"status":"done"}');
    expect(await workspace.takeResult('app')).toBeNull();
  });

  it('no lee archivos fuera del proyecto', async () => {
    await workspace.prepare('app', { name: 'x', phase: 'building' });
    await expect(workspace.readFile('app', '../otro/secreto')).rejects.toThrow(
      /fuera de/,
    );
    expect(() => workspace.resolve('../fuera')).toThrow(/fuera de/);
  });
});
