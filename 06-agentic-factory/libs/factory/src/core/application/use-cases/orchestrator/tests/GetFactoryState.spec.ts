import type { ProjectPrimitives } from '../../../../domain/Project.entity.js';
import type { FactoryEventPublisher } from '../../../../domain/outbound/FactoryEventPublisher.port.js';
import type { RunRepository } from '../../../../domain/outbound/RunRepository.port.js';
import type { ProjectPersistenceServicePort } from '../../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type { FactorySettings } from '../../../FactorySettings.js';
import { GetFactoryStateUseCase } from '../GetFactoryState.use-case.js';
import type { GetRateLimitPauseUseCase } from '../GetRateLimitPause.use-case.js';

const NOW = Date.parse('2026-11-21T08:00:00Z');
const HOUR = 60 * 60 * 1_000;

function stateWith(starts: Date[], limit: number) {
  const project = { id: 'p1', slug: 'demo' } as unknown as ProjectPrimitives;
  const useCase = new GetFactoryStateUseCase(
    {
      findAll: async () => [project],
    } as unknown as ProjectPersistenceServicePort,
    {
      findRunning: async () => [],
      startTimesSince: async () => starts,
    } as unknown as RunRepository,
    { execute: async () => null } as unknown as GetRateLimitPauseUseCase,
    { latest: () => [] } as unknown as FactoryEventPublisher,
    {
      orchestrator: { maxRunsPerProjectPerDay: limit },
    } as unknown as FactorySettings,
    () => NOW,
  );
  return useCase.execute();
}

describe('GetFactoryStateUseCase: tope diario', () => {
  it('con hueco no da hora de vuelta', async () => {
    const state = await stateWith([new Date(NOW - 2 * HOUR)], 3);
    expect(state.dailyRuns.demo).toEqual({ used: 1, limit: 3, freesAt: null });
  });

  it('lleno: vuelve cuando la corrida que lo llena sale de la ventana de 24 h', async () => {
    const starts = [20, 10, 5, 1].map((h) => new Date(NOW - h * HOUR));
    const state = await stateWith(starts, 3);
    // Con 4 corridas y tope 3, hace falta que salgan dos: la de hace 10 h es la que manda.
    expect(state.dailyRuns.demo).toEqual({
      used: 4,
      limit: 3,
      freesAt: new Date(NOW + 14 * HOUR).toISOString(),
    });
  });
});
