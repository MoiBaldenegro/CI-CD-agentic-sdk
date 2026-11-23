import type {
  IssueCommentPrimitives,
  IssuePrimitives,
  NewIssuePrimitives,
} from '../Issue.entity.js';
import {
  requireRepository,
  type ProjectPrimitives,
} from '../Project.entity.js';
import type { FactoryEventPublisher } from '../outbound/FactoryEventPublisher.port.js';
import type { IssueTracker } from '../outbound/IssueTracker.port.js';
import type { IssueStatus } from '../value-objects/issue/IssueStatus.vo.js';
import type { IssueBoardServicePort } from './contracts/IssueBoardService.port.js';

const ISSUE_CACHE_MS = 15_000;

export class IssueBoardService implements IssueBoardServicePort {
  private readonly cache = new Map<
    string,
    { at: number; issues: IssuePrimitives[] }
  >();
  private readonly labeled = new Set<string>();
  private readonly inflight = new Map<string, Promise<IssuePrimitives[]>>();
  /** Sube con cada cambio: invalida las lecturas que ya estaban en camino. */
  private readonly generation = new Map<string, number>();

  constructor(
    private readonly tracker: IssueTracker,
    private readonly events: FactoryEventPublisher,
    private readonly now: () => number = Date.now,
  ) {}

  async openIssues(
    project: ProjectPrimitives,
    fresh = false,
  ): Promise<IssuePrimitives[]> {
    const cached = this.cache.get(project.slug);
    if (!fresh && cached && this.now() - cached.at < ISSUE_CACHE_MS) {
      return cached.issues;
    }
    // Peticiones simultáneas (dashboard, bandeja, orquestador) comparten una sola
    // llamada a GitHub, siempre que haya empezado después del último cambio.
    const pending = this.inflight.get(project.slug);
    if (pending) return pending;

    const generation = this.generation.get(project.slug) ?? 0;
    const request = this.tracker
      .listOpen(requireRepository(project))
      .then((issues) => {
        // Si hubo un cambio mientras tanto, la respuesta puede ser vieja: no se guarda.
        if ((this.generation.get(project.slug) ?? 0) === generation) {
          this.cache.set(project.slug, { at: this.now(), issues });
        }
        return issues;
      })
      .finally(() => {
        if (this.inflight.get(project.slug) === request)
          this.inflight.delete(project.slug);
      });
    this.inflight.set(project.slug, request);
    return request;
  }

  comments(
    project: ProjectPrimitives,
    number: number,
  ): Promise<IssueCommentPrimitives[]> {
    return this.tracker.comments(requireRepository(project), number);
  }

  async transition(
    project: ProjectPrimitives,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    status: IssueStatus,
    comment: string,
  ): Promise<void> {
    const repo = requireRepository(project);
    await this.tracker.setStatus(repo, issue, status);
    await this.tracker.comment(repo, issue.number, comment);
    this.changed(project, { number: issue.number, status: status.value });
  }

  async setStatus(
    project: ProjectPrimitives,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    status: IssueStatus,
  ): Promise<void> {
    await this.tracker.setStatus(requireRepository(project), issue, status);
    this.changed(project, { number: issue.number, status: status.value });
  }

  comment(
    project: ProjectPrimitives,
    number: number,
    body: string,
  ): Promise<void> {
    return this.tracker.comment(requireRepository(project), number, body);
  }

  humanComment(
    project: ProjectPrimitives,
    number: number,
    body: string,
  ): Promise<void> {
    return this.tracker.humanComment(requireRepository(project), number, body);
  }

  async create(
    project: ProjectPrimitives,
    issue: NewIssuePrimitives,
  ): Promise<number> {
    const number = await this.tracker.create(requireRepository(project), issue);
    this.changed(project, { number, status: 'ready' });
    return number;
  }

  async close(
    project: ProjectPrimitives,
    issue: Pick<IssuePrimitives, 'number' | 'labels'>,
    created: number[],
  ): Promise<void> {
    await this.tracker.close(requireRepository(project), issue);
    this.changed(project, { number: issue.number, status: 'closed', created });
  }

  async ensureLabels(project: ProjectPrimitives): Promise<void> {
    if (this.labeled.has(project.id)) return;
    await this.tracker.ensureLabels(requireRepository(project));
    this.labeled.add(project.id);
  }

  private changed(
    project: ProjectPrimitives,
    data: Record<string, unknown>,
  ): void {
    this.cache.delete(project.slug);
    this.inflight.delete(project.slug);
    this.generation.set(
      project.slug,
      (this.generation.get(project.slug) ?? 0) + 1,
    );
    this.events.emit('issue.updated', project.slug, data);
  }
}
