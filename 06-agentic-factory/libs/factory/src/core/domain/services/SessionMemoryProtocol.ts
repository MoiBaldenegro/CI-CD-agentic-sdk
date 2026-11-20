/**
 * Las sesiones de agente son efímeras: la memoria del proyecto vive en
 * archivos del repo. Este protocolo define esos archivos y lo que se le
 * pide a cada sesión.
 */
export const FACTORY_DIR = '.factory';
export const MEMORY_FILE = `${FACTORY_DIR}/memory.md`;
export const HANDOFF_FILE = `${FACTORY_DIR}/handoff.md`;
/** Estado del proyecto en el repo (fase), para reconstruirlo desde GitHub. */
export const PROJECT_FILE = `${FACTORY_DIR}/project.yml`;
/** Archivo que el agente escribe al terminar un issue (ignorado por git). */
export const RESULT_FILE = `${FACTORY_DIR}/outbox/result.json`;
/** Secretos del proyecto: los pone el humano, nunca se commitean. */
export const SECRETS_FILE = '.env';

/** Lo que la fábrica ignora en el repo de cada proyecto. */
export const FACTORY_IGNORES = [
  `${FACTORY_DIR}/outbox/`,
  SECRETS_FILE,
  '.env.local',
  'node_modules/',
];

export function memoryTemplate(projectName: string): string {
  return [
    `# Memoria de ${projectName}`,
    '',
    'Decisiones, convenciones y aprendizajes que cualquier agente futuro debe conocer.',
    'Agrega entradas cortas y fechadas; no borres las de otros salvo que ya no sean ciertas.',
    '',
  ].join('\n');
}

export function handoffTemplate(): string {
  return [
    '# Handoff',
    '',
    'Estado en que quedó la última corrida y qué sigue. Cada corrida lo reescribe al terminar.',
    '',
    '- Estado: proyecto recién creado, sin trabajo previo.',
    '- Siguiente paso: lo que pida la primera tarea.',
    '',
  ].join('\n');
}

export function projectFileContent(project: {
  name: string;
  phase: string;
}): string {
  return [
    '# Lo mantiene la Agentic Factory. Fases: discovery, planning, building, maintenance, stopped.',
    `name: ${JSON.stringify(project.name)}`,
    `phase: ${project.phase}`,
    '',
  ].join('\n');
}

export function readProjectFilePhase(content: string): string | null {
  return /^phase:\s*(\w+)/m.exec(content)?.[1] ?? null;
}

/** Instrucciones de sistema de cada sesión. */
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
