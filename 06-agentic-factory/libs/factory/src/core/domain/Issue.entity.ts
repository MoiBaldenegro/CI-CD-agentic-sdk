/** Issue de GitHub tal como lo ve la fábrica (GitHub es la fuente de verdad). */
export interface IssuePrimitives {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly labels: string[];
  readonly createdAt: string;
}

export interface IssueCommentPrimitives {
  readonly author: string;
  readonly body: string;
  readonly createdAt: string;
  /** Lo escribió la fábrica (lleva FACTORY_MARKER). */
  readonly fromFactory: boolean;
}

export interface NewIssuePrimitives {
  readonly title: string;
  readonly body: string;
  readonly labels: string[];
}

/** Marca invisible en los comentarios que escribe la fábrica. */
export const FACTORY_MARKER = '<!-- agentic-factory -->';
