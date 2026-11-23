import {
  evaluateProductionReadiness,
  formatReadinessChecks,
  isProductionReady,
  readinessFixIssue,
  type ReadinessFacts,
} from '../ProductionReadiness';

const ready: ReadinessFacts = {
  testsRan: true,
  testsOk: true,
  testCommand: 'npm test',
  readme: 'x'.repeat(250),
  hasVision: true,
  openIssues: [],
};

describe('evaluateProductionReadiness', () => {
  it('todo en verde = listo', () => {
    expect(isProductionReady(evaluateProductionReadiness(ready))).toBe(true);
  });

  it.each<[string, Partial<ReadinessFacts>, string]>([
    ['sin tests', { testsRan: false }, 'Tests en verde'],
    ['tests rojos', { testsOk: false }, 'Tests en verde'],
    ['README corto', { readme: 'corto' }, 'README con instrucciones'],
    ['sin README', { readme: null }, 'README con instrucciones'],
    ['sin visión', { hasVision: false }, 'Visión documentada'],
    [
      'bug abierto',
      {
        openIssues: [
          {
            number: 9,
            title: 'b',
            body: '',
            labels: ['type:bug'],
            createdAt: '',
          },
        ],
      },
      'Sin bugs ni p0 abiertos',
    ],
  ])('%s no está listo', (_, change, failing) => {
    const checks = evaluateProductionReadiness({ ...ready, ...change });
    expect(isProductionReady(checks)).toBe(false);
    expect(checks.find((check) => !check.ok)?.name).toBe(failing);
  });

  it('el issue de arreglo es p0 y lista el checklist', () => {
    const checks = evaluateProductionReadiness({ ...ready, hasVision: false });
    const fix = readinessFixIssue(checks);
    expect(fix.labels).toContain('priority:p0');
    expect(fix.body).toContain(formatReadinessChecks(checks));
    expect(formatReadinessChecks(checks)).toContain('❌ Visión documentada');
  });
});
