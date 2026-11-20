import { isAbsolute, relative, resolve } from 'node:path';

/** Raíz donde los agentes tienen permitido trabajar (ver AGENTS.md). */
export const WORK_ROOT = resolve(process.cwd(), 'work-directory');

/** Resuelve `path` dentro de `root` y rechaza cualquier ruta que salga de él. */
export function resolveInside(path: string, root: string = WORK_ROOT): string {
  const target = resolve(root, path);

  if (target === root || !isInside(root, target)) {
    throw new Error(
      `"${path}" está fuera de ${root}. Los agentes solo pueden trabajar dentro de ./work-directory.`,
    );
  }

  return target;
}

export function isInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

/** "Mi Proyecto Ñandú!" -> "mi-proyecto-nandu" (máx. 80). */
export function toSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}
