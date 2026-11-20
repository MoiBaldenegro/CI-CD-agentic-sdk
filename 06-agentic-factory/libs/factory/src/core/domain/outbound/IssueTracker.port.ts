import type {
  IssueCommentPrimitives,
  IssuePrimitives,
  NewIssuePrimitives,
} from '../Issue.entity.js';
import type { IssueStatus } from '../value-objects/issue/IssueStatus.vo.js';
import type { RepositoryRef } from '../value-objects/project/RepositoryRef.vo.js';

/** Issues del repo de un proyecto (GitHub es el estado de la fábrica). */
export interface IssueTracker {
  ensureLabels(repo: RepositoryRef): Promise<void>;
  listOpen(repo: RepositoryRef): Promise<IssuePrimitives[]>;
  /** Deja una sola etiqueta factory:* en el issue. */
  setStatus(
    repo: RepositoryRef,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    status: IssueStatus,
  ): Promise<void>;
  /** Comentario de la fábrica (lleva FACTORY_MARKER). */
  comment(repo: RepositoryRef, number: number, body: string): Promise<void>;
  /** Comentario de una persona (desde el dashboard): sin la marca. */
  humanComment(
    repo: RepositoryRef,
    number: number,
    body: string,
  ): Promise<void>;
  comments(
    repo: RepositoryRef,
    number: number,
  ): Promise<IssueCommentPrimitives[]>;
  close(
    repo: RepositoryRef,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
  ): Promise<void>;
  /** Devuelve el número del issue creado. */
  create(repo: RepositoryRef, issue: NewIssuePrimitives): Promise<number>;
}
