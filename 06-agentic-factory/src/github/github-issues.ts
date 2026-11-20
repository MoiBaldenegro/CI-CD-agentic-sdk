import { Injectable } from '@nestjs/common';
import { ghExecutable, run } from './exec';
import type { RepoRef } from './git-workspace';

export const ISSUE_STATUSES = [
  'ready',
  'in-progress',
  'needs-human',
  'review',
  'blocked',
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const statusLabel = (status: IssueStatus) => `factory:${status}`;

/** Etiquetas que la fábrica crea en cada repo. */
export const FACTORY_LABELS: ReadonlyArray<{
  name: string;
  color: string;
  description: string;
}> = [
  { name: 'factory:ready', color: '0e8a16', description: 'Listo para que lo tome un agente' },
  { name: 'factory:in-progress', color: '1d76db', description: 'Un agente lo está trabajando' },
  { name: 'factory:needs-human', color: 'fbca04', description: 'Pausado: necesita a una persona' },
  { name: 'factory:review', color: 'd93f0b', description: 'Terminado con algo que revisar' },
  { name: 'factory:blocked', color: 'b60205', description: 'Depende de otro issue abierto' },
  { name: 'type:feature', color: 'a2eeef', description: 'Funcionalidad' },
  { name: 'type:bug', color: 'ee0701', description: 'Error' },
  { name: 'type:docs', color: '0075ca', description: 'Documentación' },
  { name: 'type:chore', color: 'cfd3d7', description: 'Mantenimiento' },
  { name: 'priority:p0', color: 'b60205', description: 'Urgente' },
  { name: 'priority:p1', color: 'd93f0b', description: 'Alta' },
  { name: 'priority:p2', color: 'fbca04', description: 'Media' },
  { name: 'priority:p3', color: 'c5def5', description: 'Baja' },
];

export interface Issue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly labels: string[];
  readonly createdAt: string;
}

export interface NewIssue {
  readonly title: string;
  readonly body: string;
  readonly labels: string[];
}

/** Issues de GitHub vía `gh` (la sesión de la máquina). */
@Injectable()
export class GitHubIssues {
  async ensureLabels(repo: RepoRef): Promise<void> {
    for (const label of FACTORY_LABELS) {
      await this.gh([
        'label',
        'create',
        label.name,
        '-R',
        full(repo),
        '--color',
        label.color,
        '--description',
        label.description,
        '--force',
      ]);
    }
  }

  async listOpen(repo: RepoRef): Promise<Issue[]> {
    const output = await this.gh([
      'issue',
      'list',
      '-R',
      full(repo),
      '--state',
      'open',
      '--limit',
      '300',
      '--json',
      'number,title,body,labels,createdAt',
    ]);
    const raw = JSON.parse(output || '[]') as Array<{
      number: number;
      title: string;
      body: string | null;
      labels: Array<{ name: string }>;
      createdAt: string;
    }>;
    return raw.map((issue) => ({
      number: issue.number,
      title: issue.title,
      body: issue.body ?? '',
      labels: issue.labels.map((label) => label.name),
      createdAt: issue.createdAt,
    }));
  }

  /** Deja una sola etiqueta factory:* en el issue. */
  async setStatus(
    repo: RepoRef,
    issue: Pick<Issue, 'number' | 'labels'>,
    status: IssueStatus,
  ): Promise<void> {
    const target = statusLabel(status);
    const toRemove = issue.labels.filter(
      (label) => label.startsWith('factory:') && label !== target,
    );
    await this.gh([
      'issue',
      'edit',
      String(issue.number),
      '-R',
      full(repo),
      '--add-label',
      target,
      ...toRemove.flatMap((label) => ['--remove-label', label]),
    ]);
  }

  async comment(repo: RepoRef, number: number, body: string): Promise<void> {
    await this.gh(
      ['issue', 'comment', String(number), '-R', full(repo), '--body-file', '-'],
      body,
    );
  }

  async close(repo: RepoRef, issue: Pick<Issue, 'number' | 'labels'>): Promise<void> {
    const factoryLabels = issue.labels.filter((label) => label.startsWith('factory:'));
    if (factoryLabels.length > 0) {
      await this.gh([
        'issue',
        'edit',
        String(issue.number),
        '-R',
        full(repo),
        ...factoryLabels.flatMap((label) => ['--remove-label', label]),
      ]);
    }
    await this.gh([
      'issue',
      'close',
      String(issue.number),
      '-R',
      full(repo),
      '--reason',
      'completed',
    ]);
  }

  /** Crea un issue y devuelve su número. */
  async create(repo: RepoRef, issue: NewIssue): Promise<number> {
    const output = await this.gh(
      [
        'issue',
        'create',
        '-R',
        full(repo),
        '--title',
        issue.title,
        '--body-file',
        '-',
        ...issue.labels.flatMap((label) => ['--label', label]),
      ],
      issue.body,
    );
    const number = Number(/\/issues\/(\d+)/.exec(output)?.[1]);
    if (!Number.isInteger(number)) {
      throw new Error(`gh issue create no devolvió la URL del issue: ${output}`);
    }
    return number;
  }

  private gh(args: string[], input?: string): Promise<string> {
    return run(ghExecutable(), args, { input });
  }
}

function full(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`;
}
