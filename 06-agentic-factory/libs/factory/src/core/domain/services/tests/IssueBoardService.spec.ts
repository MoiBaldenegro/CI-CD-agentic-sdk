import type { IssuePrimitives } from '../../Issue.entity.js';
import type { ProjectPrimitives } from '../../Project.entity.js';
import type { FactoryEventPublisher } from '../../outbound/FactoryEventPublisher.port.js';
import type { IssueTracker } from '../../outbound/IssueTracker.port.js';
import { IssueStatus } from '../../value-objects/issue/IssueStatus.vo.js';
import { IssueBoardService } from '../IssueBoardService.js';

const project = {
  id: 'p1',
  slug: 'demo',
  repository: { owner: 'o', name: 'r', baseBranch: 'main' },
} as unknown as ProjectPrimitives;

const issue = (
  number: number,
  labels: string[] = ['factory:ready'],
): IssuePrimitives => ({
  number,
  title: `#${number}`,
  body: '',
  labels,
  createdAt: '',
});

/** Tracker cuyas lecturas se resuelven a mano, para simular llamadas en paralelo. */
function setup() {
  const pending: Array<(issues: IssuePrimitives[]) => void> = [];
  const tracker = {
    listOpen: jest.fn(
      () => new Promise<IssuePrimitives[]>((resolve) => pending.push(resolve)),
    ),
    setStatus: jest.fn(async () => undefined),
  } as unknown as IssueTracker & { listOpen: jest.Mock };
  const events = { emit: jest.fn() } as unknown as FactoryEventPublisher;
  return { board: new IssueBoardService(tracker, events), tracker, pending };
}

describe('IssueBoardService.openIssues', () => {
  it('las peticiones simultáneas comparten una sola llamada a GitHub', async () => {
    const { board, tracker, pending } = setup();

    const a = board.openIssues(project);
    const b = board.openIssues(project, true);
    expect(tracker.listOpen).toHaveBeenCalledTimes(1);

    pending[0]!([issue(1)]);
    expect(await a).toEqual([issue(1)]);
    expect(await b).toEqual([issue(1)]);
    expect(await board.openIssues(project)).toEqual([issue(1)]);
    expect(tracker.listOpen).toHaveBeenCalledTimes(1);
  });

  it('no guarda en caché una lectura que empezó antes de un cambio', async () => {
    const { board, tracker, pending } = setup();

    const old = board.openIssues(project);
    await board.setStatus(project, issue(1), IssueStatus.ready());
    pending[0]!([issue(1, ['factory:needs-human'])]);
    await old;

    const fresh = board.openIssues(project);
    expect(tracker.listOpen).toHaveBeenCalledTimes(2);
    pending[1]!([issue(1)]);
    expect(await fresh).toEqual([issue(1)]);
  });
});
