import type {
  IssuePrimitives,
  NewIssuePrimitives,
} from '../../../../domain/Issue.entity.js';
import type { ProjectPrimitives } from '../../../../domain/Project.entity.js';
import type {
  ContinuousIntegration,
  FailingWorkflowRun,
} from '../../../../domain/outbound/ContinuousIntegration.port.js';
import type { IssueBoardServicePort } from '../../../../domain/services/contracts/IssueBoardService.port.js';
import {
  CI_CHECK_INTERVAL_MS,
  WatchContinuousIntegrationUseCase,
  ciIssueMarker,
} from '../WatchContinuousIntegration.use-case.js';

const project = {
  id: 'p1',
  slug: 'demo',
  repository: { owner: 'o', name: 'r', baseBranch: 'main' },
} as unknown as ProjectPrimitives;

const failing: FailingWorkflowRun = {
  workflow: 'CI',
  runId: '42',
  sha: 'abcdef1234567',
  title: 'feat: algo',
  url: 'https://github.com/o/r/actions/runs/42',
  logTail: "SyntaxError: does not provide an export named 'glob'",
};

function setup(runs: FailingWorkflowRun[]) {
  const issues: IssuePrimitives[] = [];
  const ci: ContinuousIntegration & { calls: number } = {
    calls: 0,
    async failingRuns() {
      this.calls++;
      return runs;
    },
  };
  const board = {
    openIssues: async () => issues,
    create: async (_p: ProjectPrimitives, issue: NewIssuePrimitives) => {
      const number = issues.length + 1;
      issues.push({
        number,
        title: issue.title,
        body: issue.body,
        labels: issue.labels,
        createdAt: '',
      });
      return number;
    },
  } as unknown as IssueBoardServicePort;
  let now = 1_000_000;
  const useCase = new WatchContinuousIntegrationUseCase(ci, board, () => now);
  return { useCase, issues, ci, advance: (ms: number) => (now += ms) };
}

describe('WatchContinuousIntegrationUseCase', () => {
  it('abre un issue p0 con el log cuando un workflow está en rojo', async () => {
    const { useCase, issues } = setup([failing]);

    expect(await useCase.execute(project)).toEqual([1]);
    expect(issues[0]!.title).toBe('CI en rojo: CI (abcdef1)');
    expect(issues[0]!.body).toContain("export named 'glob'");
    expect(issues[0]!.body).toContain(failing.url);
    expect(issues[0]!.body).toContain(ciIssueMarker('CI'));
    expect(issues[0]!.labels).toEqual(
      expect.arrayContaining(['factory:ready', 'type:bug', 'priority:p0']),
    );
  });

  it('no duplica el issue mientras siga abierto', async () => {
    const { useCase, issues, advance } = setup([failing]);

    await useCase.execute(project);
    advance(CI_CHECK_INTERVAL_MS);
    expect(await useCase.execute(project)).toEqual([]);
    expect(issues).toHaveLength(1);
  });

  it('no consulta GitHub más de una vez por intervalo', async () => {
    const { useCase, ci, advance } = setup([]);

    await useCase.execute(project);
    await useCase.execute(project);
    expect(ci.calls).toBe(1);
    advance(CI_CHECK_INTERVAL_MS);
    await useCase.execute(project);
    expect(ci.calls).toBe(2);
  });

  it('no hace nada con el CI en verde', async () => {
    const { useCase, issues } = setup([]);

    expect(await useCase.execute(project)).toEqual([]);
    expect(issues).toHaveLength(0);
  });
});
