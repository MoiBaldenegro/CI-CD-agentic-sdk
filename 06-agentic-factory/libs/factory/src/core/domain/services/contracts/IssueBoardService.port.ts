import type {
  IssueCommentPrimitives,
  IssuePrimitives,
  NewIssuePrimitives,
} from '../../Issue.entity.js';
import type { ProjectPrimitives } from '../../Project.entity.js';
import type { IssueStatus } from '../../value-objects/issue/IssueStatus.vo.js';

/** Issues de un proyecto con caché corta y aviso al dashboard en cada cambio. */
export interface IssueBoardServicePort {
  openIssues(
    project: ProjectPrimitives,
    fresh?: boolean,
  ): Promise<IssuePrimitives[]>;
  comments(
    project: ProjectPrimitives,
    number: number,
  ): Promise<IssueCommentPrimitives[]>;
  /** Cambia el estado, comenta como la fábrica y avisa. */
  transition(
    project: ProjectPrimitives,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    status: IssueStatus,
    comment: string,
  ): Promise<void>;
  /** Cambia el estado sin comentar (la persona ya comentó). */
  setStatus(
    project: ProjectPrimitives,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    status: IssueStatus,
  ): Promise<void>;
  comment(
    project: ProjectPrimitives,
    number: number,
    body: string,
  ): Promise<void>;
  humanComment(
    project: ProjectPrimitives,
    number: number,
    body: string,
  ): Promise<void>;
  create(
    project: ProjectPrimitives,
    issue: NewIssuePrimitives,
  ): Promise<number>;
  close(
    project: ProjectPrimitives,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    created: number[],
  ): Promise<void>;
  /** Crea las etiquetas de la fábrica una vez por arranque. */
  ensureLabels(project: ProjectPrimitives): Promise<void>;
}
