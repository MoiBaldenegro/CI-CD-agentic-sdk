import type { IssuePrimitives } from '../../../../domain/Issue.entity.js';
import type { ProjectPrimitives } from '../../../../domain/Project.entity.js';
import type { IssueBoardServicePort } from '../../../../domain/services/contracts/IssueBoardService.port.js';
import type { ProjectPersistenceServicePort } from '../../../../domain/services/contracts/ProjectPersistenceService.port.js';
import { CloseIssueUseCase } from '../CloseIssue.use-case.js';

const project = { id: 'p1', slug: 'demo' } as unknown as ProjectPrimitives;
const issue: IssuePrimitives = {
  number: 12,
  title: 't',
  body: '',
  labels: ['factory:needs-human'],
  createdAt: '',
};

function setup(open: IssuePrimitives[]) {
  const calls: string[] = [];
  const persistence = {
    getBySlug: async () => project,
  } as unknown as ProjectPersistenceServicePort;
  const board = {
    openIssues: async () => open,
    humanComment: async (_p: ProjectPrimitives, n: number, body: string) =>
      void calls.push(`comment #${n}: ${body}`),
    close: async (_p: ProjectPrimitives, i: IssuePrimitives) =>
      void calls.push(`close #${i.number}`),
  } as unknown as IssueBoardServicePort;
  return { useCase: new CloseIssueUseCase(persistence, board), calls };
}

describe('CloseIssueUseCase', () => {
  it('publica el comentario y cierra el issue', async () => {
    const { useCase, calls } = setup([issue]);

    expect(await useCase.execute('demo', 12, '  Se aplaza  ')).toEqual({
      number: 12,
      status: 'closed',
    });
    expect(calls).toEqual(['comment #12: Se aplaza', 'close #12']);
  });

  it('cierra sin comentario', async () => {
    const { useCase, calls } = setup([issue]);

    await useCase.execute('demo', 12, null);
    expect(calls).toEqual(['close #12']);
  });

  it('falla si el issue no está abierto', async () => {
    const { useCase } = setup([]);

    await expect(useCase.execute('demo', 12, null)).rejects.toThrow('not open');
  });
});
