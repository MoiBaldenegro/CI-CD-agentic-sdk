import { Injectable } from '@nestjs/common';
import {
  FACTORY_LABELS,
  FACTORY_MARKER,
  ISSUE_STATUS_LABEL_PREFIX,
  type IssueCommentPrimitives,
  type IssuePrimitives,
  type IssueStatus,
  type IssueTracker,
  type NewIssuePrimitives,
  type RepositoryRef,
} from 'lib/factory';
import { ghExecutable, run } from './gh-exec';

/** Issues de GitHub vía `gh` (la sesión de la máquina). */
@Injectable()
export class GhCliIssueTracker implements IssueTracker {
  async ensureLabels(repo: RepositoryRef): Promise<void> {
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

  async listOpen(repo: RepositoryRef): Promise<IssuePrimitives[]> {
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
    repo: RepositoryRef,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    status: IssueStatus,
  ): Promise<void> {
    const target = status.label;
    const toRemove = issue.labels.filter(
      (label) =>
        label.startsWith(ISSUE_STATUS_LABEL_PREFIX) && label !== target,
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

  /** Comentario de la fábrica (lleva la marca para distinguirlo del humano). */
  async comment(
    repo: RepositoryRef,
    number: number,
    body: string,
  ): Promise<void> {
    await this.gh(
      [
        'issue',
        'comment',
        String(number),
        '-R',
        full(repo),
        '--body-file',
        '-',
      ],
      `${body}

${FACTORY_MARKER}`,
    );
  }

  /** Comentario de una persona (desde el dashboard): sin la marca. */
  async humanComment(
    repo: RepositoryRef,
    number: number,
    body: string,
  ): Promise<void> {
    await this.gh(
      [
        'issue',
        'comment',
        String(number),
        '-R',
        full(repo),
        '--body-file',
        '-',
      ],
      body,
    );
  }

  async comments(
    repo: RepositoryRef,
    number: number,
  ): Promise<IssueCommentPrimitives[]> {
    const output = await this.gh([
      'issue',
      'view',
      String(number),
      '-R',
      full(repo),
      '--json',
      'comments',
    ]);
    const raw = JSON.parse(output || '{}') as {
      comments?: Array<{
        author?: { login?: string };
        body: string;
        createdAt: string;
      }>;
    };
    return (raw.comments ?? []).map((comment) => ({
      author: comment.author?.login ?? 'desconocido',
      body: comment.body,
      createdAt: comment.createdAt,
      fromFactory: comment.body.includes(FACTORY_MARKER),
    }));
  }

  async close(
    repo: RepositoryRef,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
  ): Promise<void> {
    const factoryLabels = issue.labels.filter((label) =>
      label.startsWith(ISSUE_STATUS_LABEL_PREFIX),
    );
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
  async create(
    repo: RepositoryRef,
    issue: NewIssuePrimitives,
  ): Promise<number> {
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
      throw new Error(
        `gh issue create no devolvió la URL del issue: ${output}`,
      );
    }
    return number;
  }

  private gh(args: string[], input?: string): Promise<string> {
    return run(ghExecutable(), args, { input });
  }
}

function full(repo: RepositoryRef): string {
  return repo.fullName;
}
