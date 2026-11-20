import type { Issue, NewIssue } from '../github/github-issues';

/** Archivo que el agente escribe al terminar (ignorado por git). */
export const RESULT_FILE = '.factory/outbox/result.json';

export type IssueOutcomeStatus = 'done' | 'needs-human' | 'blocked';

export interface ProposedIssue {
  readonly title: string;
  readonly body: string;
  readonly type: 'feature' | 'bug' | 'docs' | 'chore';
  readonly priority: 'p0' | 'p1' | 'p2' | 'p3';
}

export interface IssueResult {
  readonly status: IssueOutcomeStatus;
  readonly summary: string;
  readonly humanRequest: string | null;
  readonly nextIssues: ProposedIssue[];
}

export const MAX_NEXT_ISSUES = 3;

const PRIORITY_ORDER = ['priority:p0', 'priority:p1', 'priority:p2', 'priority:p3'];

/** Orden de trabajo: prioridad (p0 primero, sin prioridad = p2) y luego el más viejo. */
export function pickNextIssue(issues: readonly Issue[]): Issue | null {
  const ready = issues.filter((issue) => issue.labels.includes('factory:ready'));
  const rank = (issue: Issue) => {
    const index = PRIORITY_ORDER.findIndex((label) => issue.labels.includes(label));
    return index === -1 ? 2 : index;
  };
  return (
    [...ready].sort(
      (a, b) => rank(a) - rank(b) || a.number - b.number,
    )[0] ?? null
  );
}

export function buildIssuePrompt(
  issue: Pick<Issue, 'number' | 'title' | 'body'>,
  repo: { owner: string; name: string; baseBranch: string },
  openIssues: readonly Pick<Issue, 'number' | 'title'>[] = [],
): string {
  const others = openIssues.filter((other) => other.number !== issue.number);
  const backlog =
    others.length > 0
      ? [
          '',
          'Issues abiertos (ya planeados; no los propongas de nuevo ni hagas su trabajo ahora):',
          ...others.slice(0, 50).map((other) => `- #${other.number} ${other.title}`),
        ]
      : [];
  return [
    `Trabaja en el issue #${issue.number} del repositorio ${repo.owner}/${repo.name}.`,
    '',
    `Título: ${issue.title}`,
    '',
    'Descripción:',
    issue.body.trim() || '(sin descripción)',
    ...backlog,
    '',
    'Reglas:',
    '- Haz solo lo que pide este issue.',
    `- Tu directorio es un clon de ${repo.owner}/${repo.name} en la rama ${repo.baseBranch}, al día con GitHub.`,
    '- No hagas commit, push ni cambies de rama: la fábrica publica tus cambios al terminar.',
    '- No crees issues ni pull requests: proponlos en el resultado (nextIssues).',
    '- Si necesitas algo que solo una persona puede dar (credenciales, cuentas, pagos, dominios, decisiones de producto o de alcance), no lo inventes ni lo simules: termina con status "needs-human" y explica exactamente qué necesitas.',
    '- Si el issue depende de otro trabajo que aún no existe, termina con status "blocked" y explica de qué depende.',
    '',
    `Al terminar, escribe el archivo ${RESULT_FILE} con este JSON (y nada más):`,
    '{',
    '  "status": "done" | "needs-human" | "blocked",',
    '  "summary": "qué hiciste, en 1 a 5 líneas",',
    '  "humanRequest": "solo si needs-human: qué necesitas exactamente y para qué",',
    '  "nextIssues": [',
    '    { "title": "acción concreta", "body": "contexto y criterios de aceptación verificables", "type": "feature|bug|docs|chore", "priority": "p0|p1|p2|p3" }',
    '  ]',
    '}',
    '',
    `nextIssues es la siguiente acción para que el producto siga avanzando (0 a ${MAX_NEXT_ISSUES}). Antes de proponer, revisa la lista de issues abiertos, docs/ y .factory/memory.md: no repitas, ni con otras palabras, algo ya hecho o ya planeado. Si lo que sigue ya está en los issues abiertos, deja la lista vacía.`,
  ].join('\n');
}

/** Valida el JSON del agente. Devuelve null si no sirve. */
export function parseIssueResult(raw: string): IssueResult | null {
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

  const text = (input: unknown, max: number) =>
    typeof input === 'string' ? input.trim().slice(0, max) : '';

  const nextIssues = Array.isArray(value.nextIssues)
    ? value.nextIssues
        .map((item): ProposedIssue | null => {
          if (item === null || typeof item !== 'object') return null;
          const issue = item as Record<string, unknown>;
          const title = text(issue.title, 200);
          if (!title) return null;
          return {
            title,
            body: text(issue.body, 20_000),
            type: (['feature', 'bug', 'docs', 'chore'] as const).find((t) => t === issue.type) ?? 'feature',
            priority: (['p0', 'p1', 'p2', 'p3'] as const).find((p) => p === issue.priority) ?? 'p2',
          };
        })
        .filter((issue): issue is ProposedIssue => issue !== null)
        .slice(0, MAX_NEXT_ISSUES)
    : [];

  return {
    status: value.status,
    summary: text(value.summary, 5_000),
    humanRequest: text(value.humanRequest, 5_000) || null,
    nextIssues,
  };
}

/**
 * Convierte las propuestas en issues nuevos: descarta títulos ya abiertos y
 * respeta el tope de issues abiertos del proyecto.
 */
export function planNewIssues(
  proposed: readonly ProposedIssue[],
  openIssues: readonly Pick<Issue, 'title'>[],
  maxOpen: number,
  parentNumber: number,
): NewIssue[] {
  const normalize = (title: string) =>
    title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();
  const taken = new Set(openIssues.map((issue) => normalize(issue.title)));
  const room = Math.max(0, maxOpen - openIssues.length);
  const result: NewIssue[] = [];

  for (const issue of proposed) {
    if (result.length >= room) break;
    const key = normalize(issue.title);
    if (taken.has(key)) continue;
    taken.add(key);
    result.push({
      title: issue.title,
      body: `${issue.body}\n\n---\nPropuesto por la fábrica al cerrar #${parentNumber}.`.trim(),
      labels: ['factory:ready', `type:${issue.type}`, `priority:${issue.priority}`],
    });
  }
  return result;
}
