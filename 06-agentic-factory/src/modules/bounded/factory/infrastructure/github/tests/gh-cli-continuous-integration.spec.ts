import {
  cleanLogTail,
  latestCompletedByWorkflow,
} from '../gh-cli-continuous-integration';

const base = { headSha: 's', displayTitle: 't', url: 'u' };

describe('latestCompletedByWorkflow', () => {
  it('toma la ejecución terminada más reciente de cada workflow', () => {
    const latest = latestCompletedByWorkflow([
      {
        ...base,
        databaseId: 5,
        workflowName: 'CI',
        status: 'in_progress',
        conclusion: '',
      },
      {
        ...base,
        databaseId: 4,
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'success',
      },
      {
        ...base,
        databaseId: 3,
        workflowName: 'CI',
        status: 'completed',
        conclusion: 'failure',
      },
      {
        ...base,
        databaseId: 2,
        workflowName: 'Pages',
        status: 'completed',
        conclusion: 'cancelled',
      },
      {
        ...base,
        databaseId: 1,
        workflowName: 'Pages',
        status: 'completed',
        conclusion: 'failure',
      },
    ]);

    expect(latest.map((r) => [r.workflowName, r.databaseId])).toEqual([
      ['CI', 4],
      ['Pages', 1],
    ]);
  });
});

describe('cleanLogTail', () => {
  it('quita job, paso, marca de tiempo y colores', () => {
    const log = [
      'package\tRun pnpm size\t2026-11-20T21:32:41.4669486Z \x1b[31mSyntaxError: no glob\x1b[39m',
      'package\tRun pnpm size\t2026-11-20T21:32:41.4669999Z ##[group]Run pnpm size',
      'package\tRun pnpm size\t2026-11-20T21:32:41.5313963Z ##[error]Process completed with exit code 1.',
    ].join('\n');

    expect(cleanLogTail(log)).toBe(
      'SyntaxError: no glob\n##[error]Process completed with exit code 1.',
    );
  });

  it('no deja cerrar el bloque de código del issue', () => {
    expect(cleanLogTail('a\tb\t2026-01-01T00:00:00Z ```')).toBe("'''");
  });
});
