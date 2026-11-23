import {
  FACTORY_IGNORES,
  HANDOFF_FILE,
  handoffTemplate,
  MEMORY_FILE,
  memoryTemplate,
  PROJECT_FILE,
  projectFileContent,
  readProjectFilePhase,
  RESULT_FILE,
  SecretName,
  SECRETS_FILE,
  type ProjectWorkspace,
} from 'lib/factory';
import { existsSync } from 'node:fs';
import {
  appendFile,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { AGENT_WORK_ROOT } from '../../../../../global/agent.config';

/** Carpetas de proyecto dentro de work-directory (la única raíz permitida). */
export class FsProjectWorkspace implements ProjectWorkspace {
  constructor(private readonly root: string = AGENT_WORK_ROOT) {}

  resolve(directory: string): string {
    return resolveInside(directory, this.root);
  }

  async isEmpty(directory: string): Promise<boolean> {
    const path = this.resolve(directory);
    return !existsSync(path) || (await readdir(path)).length === 0;
  }

  async prepare(
    directory: string,
    project: { name: string; phase: string },
  ): Promise<void> {
    const path = this.resolve(directory);
    await mkdir(path, { recursive: true });
    await ensureMemoryFiles(path, project.name);
    await ensureFactoryIgnores(path);
    await writeIfChanged(join(path, PROJECT_FILE), projectFileContent(project));
  }

  async readPhase(directory: string): Promise<string | null> {
    const content = await this.readFile(directory, PROJECT_FILE);
    return content === null ? null : readProjectFilePhase(content);
  }

  async readSecrets(directory: string): Promise<Map<string, string>> {
    const content = await this.readFile(directory, SECRETS_FILE);
    const result = new Map<string, string>();
    for (const line of (content ?? '').split(/\r?\n/)) {
      const match = /^\s*([A-Z_][A-Z0-9_]*)\s*=(.*)$/.exec(line);
      if (match)
        result.set(match[1], match[2].trim().replace(/^"(.*)"$/, '$1'));
    }
    return result;
  }

  async writeSecret(
    directory: string,
    name: string,
    value: string | null,
  ): Promise<void> {
    SecretName.from(name);
    SecretName.assertValue(value);
    const path = this.resolve(directory);
    await mkdir(path, { recursive: true });
    await ensureFactoryIgnores(path);

    const file = join(path, SECRETS_FILE);
    const lines = existsSync(file)
      ? (await readFile(file, 'utf8')).split(/\r?\n/)
      : [];
    const kept = lines.filter(
      (line) =>
        line.trim() !== '' && !new RegExp(`^\\s*${name}\\s*=`).test(line),
    );
    if (value !== null) kept.push(`${name}=${JSON.stringify(value)}`);
    await writeFile(file, kept.length ? `${kept.join('\n')}\n` : '', {
      encoding: 'utf8',
      mode: 0o600,
    });
  }

  async clearResult(directory: string): Promise<void> {
    await rm(join(this.resolve(directory), RESULT_FILE), { force: true });
  }

  async takeResult(directory: string): Promise<string | null> {
    const content = await this.readFile(directory, RESULT_FILE);
    await this.clearResult(directory);
    return content;
  }

  async readFile(directory: string, path: string): Promise<string | null> {
    const file = resolveInside(path, this.resolve(directory));
    return existsSync(file) ? readFile(file, 'utf8') : null;
  }
}

/** Resuelve `path` dentro de `root` y rechaza cualquier ruta que salga de él. */
export function resolveInside(
  path: string,
  root: string = AGENT_WORK_ROOT,
): string {
  const target = resolve(root, path);
  const rel = relative(root, target);

  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(
      `"${path}" está fuera de ${root}. Los agentes solo pueden trabajar dentro de ./work-directory.`,
    );
  }
  return target;
}

/** Crea memory.md y handoff.md si no existen (no pisa nada). */
export async function ensureMemoryFiles(
  projectDir: string,
  projectName: string,
): Promise<void> {
  await mkdir(dirname(join(projectDir, MEMORY_FILE)), { recursive: true });
  await writeIfMissing(
    join(projectDir, MEMORY_FILE),
    memoryTemplate(projectName),
  );
  await writeIfMissing(join(projectDir, HANDOFF_FILE), handoffTemplate());
}

/** Agrega una línea al .gitignore del proyecto si no está. */
export async function ensureIgnored(
  directory: string,
  line: string,
): Promise<void> {
  const path = join(directory, '.gitignore');
  const current = existsSync(path) ? await readFile(path, 'utf8') : '';
  if (current.split(/\r?\n/).some((existing) => existing.trim() === line)) {
    return;
  }
  const prefix = current.length > 0 && !current.endsWith('\n') ? '\n' : '';
  await appendFile(path, `${prefix}${line}\n`, 'utf8');
}

export async function ensureFactoryIgnores(directory: string): Promise<void> {
  for (const line of FACTORY_IGNORES) {
    await ensureIgnored(directory, line);
  }
}

async function writeIfMissing(path: string, content: string): Promise<void> {
  try {
    await writeFile(path, content, { encoding: 'utf8', flag: 'wx' });
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw error;
    }
  }
}

async function writeIfChanged(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const current = existsSync(path) ? await readFile(path, 'utf8') : '';
  if (current !== content) {
    await writeFile(path, content, 'utf8');
  }
}
