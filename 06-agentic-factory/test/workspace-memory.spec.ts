import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  buildSessionSystemPrompt,
  ensureMemoryFiles,
  HANDOFF_FILE,
  MEMORY_FILE,
} from '../src/agents/memory-protocol';
import { resolveInside, toSlug, WORK_ROOT } from '../src/workspace/workspace';

describe('workspace', () => {
  it('resuelve rutas dentro de work-directory', () => {
    expect(resolveInside('mi-proyecto')).toBe(
      resolve(WORK_ROOT, 'mi-proyecto'),
    );
  });

  it.each(['..', '../otro', '../../etc', resolve('/'), '.', ''])(
    'rechaza %p',
    (path) => {
      expect(() => resolveInside(path)).toThrow(/fuera de/);
    },
  );

  it('toSlug normaliza acentos y símbolos', () => {
    expect(toSlug('  Mi Proyecto Ñandú!! ')).toBe('mi-proyecto-nandu');
    expect(toSlug('***')).toBe('');
  });
});

describe('memory protocol', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'factory-memory-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('crea memory.md y handoff.md', async () => {
    await ensureMemoryFiles(dir, 'Café Aurora');
    expect(await readFile(join(dir, MEMORY_FILE), 'utf8')).toContain(
      '# Memoria de Café Aurora',
    );
    expect(await readFile(join(dir, HANDOFF_FILE), 'utf8')).toContain(
      '# Handoff',
    );
  });

  it('no pisa archivos existentes', async () => {
    await ensureMemoryFiles(dir, 'x');
    await writeFile(join(dir, MEMORY_FILE), 'mío', 'utf8');
    await ensureMemoryFiles(dir, 'x');
    expect(await readFile(join(dir, MEMORY_FILE), 'utf8')).toBe('mío');
  });

  it('el prompt de sesión exige leer y actualizar la memoria', () => {
    const prompt = buildSessionSystemPrompt('/w/p');
    expect(prompt).toContain('/w/p');
    expect(prompt).toContain(MEMORY_FILE);
    expect(prompt).toContain(`Reescribe ${HANDOFF_FILE}`);
    expect(prompt).toMatch(/efímera/);
  });
});
