import type { IssuePrimitives, NewIssuePrimitives } from '../Issue.entity.js';
import { IssuePriority } from '../value-objects/issue/IssuePriority.vo.js';
import { readyIssueLabels } from './IssueBacklogProtocol.js';

/**
 * Checklist determinista de production-ready: el planificador lo propone,
 * pero la fábrica lo comprueba antes de pasar a mantenimiento.
 */
export interface ReadinessFacts {
  readonly testsRan: boolean;
  readonly testsOk: boolean;
  readonly testCommand: string | null;
  readonly readme: string | null;
  readonly hasVision: boolean;
  /** Issues abiertos sin contar el del planificador. */
  readonly openIssues: readonly IssuePrimitives[];
}

export interface ReadinessCheck {
  readonly name: string;
  readonly ok: boolean;
  readonly detail: string;
}

const MIN_README_CHARS = 200;

export function evaluateProductionReadiness(
  facts: ReadinessFacts,
): ReadinessCheck[] {
  const urgent = facts.openIssues.filter(
    (issue) =>
      IssuePriority.fromLabels(issue.labels).isUrgent() ||
      issue.labels.includes('type:bug'),
  );
  const readme = facts.readme ?? '';

  return [
    {
      name: 'Tests en verde',
      ok: facts.testsRan && facts.testsOk,
      detail: facts.testsRan
        ? `\`${facts.testCommand}\``
        : 'no se detectó una suite de tests',
    },
    {
      name: 'README con instrucciones',
      ok: readme.trim().length >= MIN_README_CHARS,
      detail:
        facts.readme === null
          ? 'falta README.md'
          : `${readme.length} caracteres`,
    },
    {
      name: 'Visión documentada',
      ok: facts.hasVision,
      detail: 'docs/vision.md',
    },
    {
      name: 'Sin bugs ni p0 abiertos',
      ok: urgent.length === 0,
      detail: urgent.map((issue) => `#${issue.number}`).join(', ') || 'ninguno',
    },
  ];
}

export function isProductionReady(checks: readonly ReadinessCheck[]): boolean {
  return checks.every((check) => check.ok);
}

export function formatReadinessChecks(
  checks: readonly ReadinessCheck[],
): string {
  return checks
    .map(
      (check) => `- ${check.ok ? '✅' : '❌'} ${check.name} (${check.detail})`,
    )
    .join('\n');
}

/** Issue p0 para cumplir lo que falta del checklist. */
export function readinessFixIssue(
  checks: readonly ReadinessCheck[],
): NewIssuePrimitives {
  return {
    title: 'Cumplir el checklist production-ready',
    body: `El planificador declaró el producto listo, pero falla el checklist:\n\n${formatReadinessChecks(checks)}`,
    labels: readyIssueLabels('chore', IssuePriority.from('p0')),
  };
}
