import type {
  IssueCommentPrimitives,
  IssuePrimitives,
  NewIssuePrimitives,
} from '../Issue.entity.js';
import { IssuePriority } from '../value-objects/issue/IssuePriority.vo.js';
import { IssueRole } from '../value-objects/issue/IssueRole.vo.js';
import {
  IGNORE_LABEL,
  ISSUE_STATUS_LABEL_PREFIX,
  IssueStatus,
} from '../value-objects/issue/IssueStatus.vo.js';
import type { IssueType, ProposedIssue } from './IssueAgentProtocol.js';

/** Etiquetas que la fábrica crea en cada repo. */
export const FACTORY_LABELS: ReadonlyArray<{
  name: string;
  color: string;
  description: string;
}> = [
  {
    name: 'factory:ready',
    color: '0e8a16',
    description: 'Listo para que lo tome un agente',
  },
  {
    name: 'factory:in-progress',
    color: '1d76db',
    description: 'Un agente lo está trabajando',
  },
  {
    name: 'factory:needs-human',
    color: 'fbca04',
    description: 'Pausado: necesita a una persona',
  },
  {
    name: 'factory:review',
    color: 'd93f0b',
    description: 'Terminado con algo que revisar',
  },
  {
    name: 'factory:blocked',
    color: 'b60205',
    description: 'Depende de otro issue abierto',
  },
  {
    name: IGNORE_LABEL,
    color: 'ededed',
    description: 'La fábrica no toca este issue',
  },
  { name: 'type:feature', color: 'a2eeef', description: 'Funcionalidad' },
  { name: 'type:bug', color: 'ee0701', description: 'Error' },
  { name: 'type:docs', color: '0075ca', description: 'Documentación' },
  { name: 'type:chore', color: 'cfd3d7', description: 'Mantenimiento' },
  { name: 'priority:p0', color: 'b60205', description: 'Urgente' },
  { name: 'priority:p1', color: 'd93f0b', description: 'Alta' },
  { name: 'priority:p2', color: 'fbca04', description: 'Media' },
  { name: 'priority:p3', color: 'c5def5', description: 'Baja' },
  {
    name: 'role:discovery',
    color: '5319e7',
    description: 'Agente de descubrimiento (define el producto)',
  },
  {
    name: 'role:planner',
    color: '7057ff',
    description: 'Agente planificador (docs y backlog)',
  },
];

/** Etiquetas de un issue nuevo listo para la fábrica. */
export function readyIssueLabels(
  type: IssueType,
  priority: IssuePriority,
  role: IssueRole = IssueRole.constructorRole(),
): string[] {
  return [
    IssueStatus.ready().label,
    `type:${type}`,
    priority.label,
    ...(role.label ? [role.label] : []),
  ];
}

/** Orden de trabajo: prioridad (sin prioridad = p2) y luego el más viejo. */
export function pickNextIssue(
  issues: readonly IssuePrimitives[],
): IssuePrimitives | null {
  const ready = issues.filter(
    (issue) =>
      IssueStatus.fromLabels(issue.labels)?.value === 'ready' &&
      !issue.labels.includes(IGNORE_LABEL),
  );
  const rank = (issue: IssuePrimitives) =>
    IssuePriority.fromLabels(issue.labels).rank;

  return (
    [...ready].sort((a, b) => rank(a) - rank(b) || a.number - b.number)[0] ??
    null
  );
}

/** Issues sin estado de la fábrica: los abrió una persona y hay que tomarlos. */
export function untriaged(
  issues: readonly IssuePrimitives[],
): IssuePrimitives[] {
  return issues.filter(
    (issue) =>
      !issue.labels.some((label) =>
        label.startsWith(ISSUE_STATUS_LABEL_PREFIX),
      ),
  );
}

/** Issues con un estado de la fábrica (en cola, en curso o esperando). */
export function activeIssues(
  issues: readonly IssuePrimitives[],
): IssuePrimitives[] {
  return issues.filter(
    (issue) => IssueStatus.fromLabels(issue.labels) !== null,
  );
}

/**
 * Un issue en needs-human se retoma cuando una persona comentó después
 * del último comentario de la fábrica.
 */
export function humanAnswered(
  comments: readonly IssueCommentPrimitives[],
): boolean {
  const lastFactory = comments.reduce(
    (last, comment, index) => (comment.fromFactory ? index : last),
    -1,
  );
  return comments
    .slice(lastFactory + 1)
    .some((comment) => !comment.fromFactory && comment.body.trim());
}

/**
 * Convierte las propuestas del agente en issues nuevos: descarta títulos ya
 * abiertos y respeta el tope de issues abiertos del proyecto.
 */
export function planNewIssues(
  proposed: readonly ProposedIssue[],
  openIssues: readonly Pick<IssuePrimitives, 'title'>[],
  maxOpen: number,
  parentNumber: number,
): NewIssuePrimitives[] {
  const taken = new Set(openIssues.map((issue) => normalizeTitle(issue.title)));
  const room = Math.max(0, maxOpen - openIssues.length);
  const result: NewIssuePrimitives[] = [];

  for (const issue of proposed) {
    if (result.length >= room) break;
    const key = normalizeTitle(issue.title);
    if (taken.has(key)) continue;
    taken.add(key);
    result.push({
      title: issue.title,
      body: `${issue.body}\n\n---\nPropuesto por la fábrica al cerrar #${parentNumber}.`.trim(),
      labels: readyIssueLabels(issue.type, issue.priority, issue.role),
    });
  }
  return result;
}

/** Issue que despierta al planificador cuando el backlog se vacía. */
export function backlogReviewIssue(): NewIssuePrimitives {
  return {
    title: 'Revisar el producto y planear lo siguiente',
    body: [
      'El backlog quedó vacío. Revisa el estado del producto contra docs/vision.md:',
      '- Si falta trabajo para el MVP o hay bugs conocidos, propón los issues.',
      '- Si el producto ya cumple el checklist production-ready, márcalo (productionReady: true).',
    ].join('\n'),
    labels: readyIssueLabels(
      'chore',
      IssuePriority.from('p1'),
      IssueRole.planner(),
    ),
  };
}

/** Issue de arranque de un proyecto nacido de una idea. */
export function discoveryIssue(idea: string): NewIssuePrimitives {
  return {
    title: 'Definir el producto (descubrimiento)',
    body: ['Idea del humano:', '', idea.trim()].join('\n'),
    labels: readyIssueLabels(
      'docs',
      IssuePriority.from('p0'),
      IssueRole.discovery(),
    ),
  };
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
