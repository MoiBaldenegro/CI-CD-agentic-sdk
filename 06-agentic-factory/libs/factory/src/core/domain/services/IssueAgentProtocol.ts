import {
  FACTORY_MARKER,
  type IssueCommentPrimitives,
  type IssuePrimitives,
} from '../Issue.entity.js';
import { IssuePriority } from '../value-objects/issue/IssuePriority.vo.js';
import {
  IssueRole,
  type IssueRoleValue,
} from '../value-objects/issue/IssueRole.vo.js';
import type { RepositoryRef } from '../value-objects/project/RepositoryRef.vo.js';
import { RESULT_FILE, SECRETS_FILE } from './SessionMemoryProtocol.js';

/**
 * Contrato entre la fábrica y el agente que trabaja un issue: qué se le
 * pide (prompt por rol) y qué debe dejar al terminar (RESULT_FILE).
 */
export type IssueResultStatus = 'done' | 'needs-human' | 'blocked';

export const ISSUE_TYPES = ['feature', 'bug', 'docs', 'chore'] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];

export interface ProposedIssue {
  readonly title: string;
  readonly body: string;
  readonly type: IssueType;
  readonly priority: IssuePriority;
  readonly role: IssueRole;
}

export interface IssueResult {
  readonly status: IssueResultStatus;
  readonly summary: string;
  readonly humanRequest: string | null;
  readonly nextIssues: ProposedIssue[];
  /** Solo el planificador: el producto cumple el checklist production-ready. */
  readonly productionReady: boolean;
}

const ROLE_INSTRUCTIONS: Record<IssueRoleValue, string[]> = {
  constructor: [
    'Tu rol: CONSTRUCTOR. Implementa lo que pide el issue con código y tests.',
    '- Haz solo lo que pide este issue.',
    '- Deja los tests en verde: la fábrica corre la suite antes de publicar y, si falla, no publica y te devuelve el issue.',
  ],
  discovery: [
    'Tu rol: DESCUBRIMIENTO. Conviertes la idea del humano (cuerpo del issue y comentarios) en una definición de producto.',
    '- Si falta información esencial para construir un MVP útil (para quién es, qué debe hacer lo principal, restricciones que solo el humano conoce), termina con status "needs-human" y en humanRequest haz hasta 5 preguntas concretas y numeradas.',
    '- No preguntes lo que puedas decidir con un supuesto razonable: decídelo y anótalo como supuesto.',
    '- Cuando tengas lo necesario, escribe docs/vision.md: problema, usuarios, alcance del MVP (lista verificable), fuera de alcance, supuestos, stack elegido y criterios de éxito.',
    '- No escribas código de producto.',
    '- En nextIssues propone exactamente 1 issue con role "planner" para planear la arquitectura y el backlog.',
  ],
  planner: [
    'Tu rol: PLANIFICADOR. Mantienes la arquitectura y el backlog.',
    '- Lee docs/vision.md (si existe), docs/, el código y los issues abiertos.',
    '- Escribe o actualiza docs/architecture.md (componentes, stack, estructura de carpetas, cómo correr y probar) y docs/backlog.md (lista ordenada de lo que falta).',
    `- En nextIssues propone hasta ${IssueRole.planner().maxFollowUps} issues pequeños (cada uno cabe en una sesión), con role "constructor", criterios de aceptación verificables y prioridades. El primero debe dejar el proyecto ejecutable con tests (esqueleto) si aún no existe.`,
    '- No escribas código de producto.',
    '- Este issue se cierra al terminar tu corrida. Si pide trabajo de construcción, medición o investigación (no de planificación), no lo descartes: proponlo en nextIssues como issue "constructor" con el mismo alcance, la misma prioridad y la referencia a este issue, para que el trabajo no se pierda.',
    '- Si el alcance del MVP de docs/vision.md ya está completo, los tests pasan, el README explica cómo instalar, correr y probar, y no quedan bugs conocidos ni issues p0, el producto está listo para producción: pon "productionReady": true y deja nextIssues vacía.',
  ],
};

export function buildIssuePrompt(
  issue: Pick<IssuePrimitives, 'number' | 'title' | 'body' | 'labels'>,
  repo: RepositoryRef,
  openIssues: readonly Pick<IssuePrimitives, 'number' | 'title'>[] = [],
  comments: readonly IssueCommentPrimitives[] = [],
): string {
  const role = IssueRole.fromLabels(issue.labels);
  const others = openIssues.filter((other) => other.number !== issue.number);
  const backlog =
    others.length > 0
      ? [
          '',
          'Issues abiertos (ya planeados; no los propongas de nuevo ni hagas su trabajo ahora):',
          ...others
            .slice(0, 50)
            .map((other) => `- #${other.number} ${other.title}`),
        ]
      : [];
  const conversation =
    comments.length > 0
      ? [
          '',
          'Conversación del issue (lo más reciente al final; las respuestas del humano mandan):',
          ...comments
            .slice(-15)
            .map(
              (comment) =>
                `[${comment.fromFactory ? 'fábrica' : `humano @${comment.author}`}] ${comment.body
                  .replace(FACTORY_MARKER, '')
                  .trim()
                  .slice(0, 3000)}`,
            ),
        ]
      : [];

  return [
    `Trabaja en el issue #${issue.number} del repositorio ${repo.fullName}.`,
    '',
    `Título: ${issue.title}`,
    '',
    'Descripción:',
    issue.body.trim() || '(sin descripción)',
    ...conversation,
    ...backlog,
    '',
    ...ROLE_INSTRUCTIONS[role.value],
    '',
    'Reglas para todos los roles:',
    `- Tu directorio es un clon de ${repo.fullName} en la rama ${repo.baseBranch}, al día con GitHub.`,
    '- No hagas commit, push ni cambies de rama: la fábrica publica tus cambios al terminar.',
    '- No crees issues ni pull requests: proponlos en el resultado (nextIssues).',
    '- No uses gh ni la API de GitHub (están bloqueados): los issues abiertos y la conversación del issue ya vienen en este mensaje. Si necesitas verificar, corre los tests y comandos del proyecto, por separado del resto.',
    `- Los secretos (API keys, tokens, contraseñas) viven en ${SECRETS_FILE}, que no se commitea. Léelos desde el entorno o ese archivo; nunca los escribas en código, docs, tests ni en tu respuesta.`,
    `- Si necesitas algo que solo una persona puede dar (un secreto que falta en ${SECRETS_FILE}, cuentas, pagos, dominios, datos personales, borrar datos, decisiones de producto o de alcance), no lo inventes ni lo simules: termina con status "needs-human" y explica exactamente qué necesitas (si es un secreto, el nombre exacto de la variable).`,
    '- Lo que se puede conseguir sin una persona lo consigues tú, no lo pides: descargar modelos, datasets o archivos públicos (de Hugging Face, npm, GitHub…), instalar dependencias, crear entornos (venv, node_modules) y usar las herramientas de esta máquina (navegadores como Chrome, GPU, Python, Docker). Guarda lo pesado o descargado en una carpeta ignorada por git dentro de tu directorio y deja el script que lo descarga. "needs-human" es solo para lo que de verdad requiere a una persona; si lo intentaste y falló, explica qué probaste y el error exacto.',
    '- Si el issue depende de otro trabajo que aún no existe, termina con status "blocked" y explica de qué depende.',
    '',
    `Al terminar, escribe el archivo ${RESULT_FILE} con este JSON (y nada más):`,
    '{',
    '  "status": "done" | "needs-human" | "blocked",',
    '  "summary": "qué hiciste, en 1 a 5 líneas",',
    '  "humanRequest": "solo si needs-human: qué necesitas exactamente y para qué",',
    '  "productionReady": false,',
    '  "nextIssues": [',
    '    { "title": "acción concreta", "body": "contexto y criterios de aceptación verificables", "type": "feature|bug|docs|chore", "priority": "p0|p1|p2|p3", "role": "constructor|planner" }',
    '  ]',
    '}',
    '',
    `nextIssues es la siguiente acción para que el producto siga avanzando (0 a ${role.maxFollowUps}). Antes de proponer, revisa la lista de issues abiertos, docs/ y .factory/memory.md: no repitas, ni con otras palabras, algo ya hecho o ya planeado. Si lo que sigue ya está en los issues abiertos, deja la lista vacía.`,
  ].join('\n');
}

/** Valida el JSON que dejó el agente. Devuelve null si no sirve. */
export function parseIssueResult(
  raw: string,
  role: IssueRole = IssueRole.constructorRole(),
): IssueResult | null {
  let data: unknown;
  try {
    data = JSON.parse(raw.replace(/^﻿/, ''));
  } catch {
    return null;
  }
  if (data === null || typeof data !== 'object') {
    return null;
  }
  const value = data as Record<string, unknown>;
  if (
    value.status !== 'done' &&
    value.status !== 'needs-human' &&
    value.status !== 'blocked'
  ) {
    return null;
  }

  const nextIssues = Array.isArray(value.nextIssues)
    ? value.nextIssues
        .map((item) => parseProposal(item, role))
        .filter((issue): issue is ProposedIssue => issue !== null)
        .slice(0, role.maxFollowUps)
    : [];

  return {
    status: value.status,
    summary: text(value.summary, 5_000),
    humanRequest: text(value.humanRequest, 5_000) || null,
    nextIssues,
    productionReady: role.isPlanner() && value.productionReady === true,
  };
}

function parseProposal(item: unknown, role: IssueRole): ProposedIssue | null {
  if (item === null || typeof item !== 'object') return null;
  const issue = item as Record<string, unknown>;
  const title = text(issue.title, 200);
  if (!title) return null;

  return {
    title,
    body: text(issue.body, 20_000),
    type: ISSUE_TYPES.find((type) => type === issue.type) ?? 'feature',
    priority: IssuePriority.from(issue.priority),
    // Descubrimiento nunca abre trabajo de constructor directo.
    role: role.isDiscovery()
      ? IssueRole.planner()
      : IssueRole.fromProposal(issue.role),
  };
}

function text(input: unknown, max: number): string {
  return typeof input === 'string' ? input.trim().slice(0, max) : '';
}
