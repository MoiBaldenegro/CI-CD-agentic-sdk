import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MEMORY_DIR = '.factory';
export const MEMORY_FILE = `${MEMORY_DIR}/memory.md`;
export const HANDOFF_FILE = `${MEMORY_DIR}/handoff.md`;

/** Crea los archivos de memoria del proyecto si no existen (no pisa nada). */
export async function ensureMemoryFiles(
  projectDir: string,
  projectName: string,
): Promise<void> {
  await mkdir(join(projectDir, MEMORY_DIR), { recursive: true });

  await writeIfMissing(
    join(projectDir, MEMORY_FILE),
    [
      `# Memoria de ${projectName}`,
      '',
      'Decisiones, convenciones y aprendizajes que cualquier agente futuro debe conocer.',
      'Agrega entradas cortas y fechadas; no borres las de otros salvo que ya no sean ciertas.',
      '',
    ].join('\n'),
  );

  await writeIfMissing(
    join(projectDir, HANDOFF_FILE),
    [
      '# Handoff',
      '',
      'Estado en que quedó la última corrida y qué sigue. Cada corrida lo reescribe al terminar.',
      '',
      '- Estado: proyecto recién creado, sin trabajo previo.',
      '- Siguiente paso: lo que pida la primera tarea.',
      '',
    ].join('\n'),
  );
}

/**
 * Instrucciones de sistema de cada sesión. Las sesiones son efímeras:
 * todo lo que no quede en archivos se pierde al terminar.
 */
export function buildSessionSystemPrompt(projectDir: string): string {
  return [
    'Eres un agente del Agentic Factory trabajando en un proyecto de software.',
    '',
    `Directorio del proyecto (el único donde puedes trabajar): ${projectDir}`,
    'No leas, crees ni modifiques nada fuera de ese directorio.',
    '',
    'Esta sesión es efímera: al terminar se pierde todo lo que no esté escrito en archivos del proyecto.',
    'Al empezar:',
    `- Lee ${MEMORY_FILE} y ${HANDOFF_FILE}.`,
    '- Si existe docs/, revisa lo que sea relevante para la tarea.',
    'Al terminar, antes de responder:',
    `- Reescribe ${HANDOFF_FILE}: qué hiciste, en qué estado quedó y cuál es el siguiente paso concreto.`,
    `- Si tomaste decisiones o aprendiste algo que otro agente necesite saber, agrégalo a ${MEMORY_FILE} (entradas cortas y fechadas).`,
    '',
    'Termina con un resumen breve de lo que hiciste.',
  ].join('\n');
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
