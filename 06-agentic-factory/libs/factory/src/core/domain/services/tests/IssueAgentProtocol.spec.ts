import {
  FACTORY_MARKER,
  type IssueCommentPrimitives,
} from '../../Issue.entity';
import { IssueRole } from '../../value-objects/issue/IssueRole.vo';
import { RepositoryRef } from '../../value-objects/project/RepositoryRef.vo';
import { buildIssuePrompt, parseIssueResult } from '../IssueAgentProtocol';
import { backlogReviewIssue, discoveryIssue } from '../IssueBacklogProtocol';
import { RESULT_FILE } from '../SessionMemoryProtocol';

const repo = RepositoryRef.from('o', 'r', 'main');

const comment = (
  body: string,
  fromFactory: boolean,
): IssueCommentPrimitives => ({
  author: 'moi',
  body: fromFactory ? `${body}\n\n${FACTORY_MARKER}` : body,
  createdAt: '2026-11-20T00:00:00Z',
  fromFactory,
});

describe('buildIssuePrompt', () => {
  it('incluye el issue, las reglas y el archivo de resultado', () => {
    const prompt = buildIssuePrompt(
      { number: 7, title: 'Agregar login', body: 'Con email', labels: [] },
      repo,
    );
    expect(prompt).toContain('#7');
    expect(prompt).toContain('o/r');
    expect(prompt).toContain('Agregar login');
    expect(prompt).toContain('Con email');
    expect(prompt).toContain(RESULT_FILE);
    expect(prompt).toContain('No hagas commit');
    expect(prompt).toContain('lo consigues tú, no lo pides');
    expect(prompt).not.toContain('Issues abiertos');
  });

  it('lista los demás issues abiertos para no duplicarlos', () => {
    const prompt = buildIssuePrompt(
      { number: 1, title: 'Base', body: '', labels: [] },
      repo,
      [
        { number: 1, title: 'Base' },
        { number: 2, title: 'Suma y resta' },
      ],
    );
    expect(prompt).toContain('- #2 Suma y resta');
    expect(prompt).not.toContain('- #1 Base');
  });

  it('incluye la conversación sin la marca de la fábrica', () => {
    const prompt = buildIssuePrompt(
      { number: 4, title: 'Integrar clima', body: 'Usa la API', labels: [] },
      repo,
      [],
      [
        comment('Necesito WEATHER_KEY', true),
        comment('Listo, está en .env', false),
      ],
    );
    expect(prompt).toContain('[fábrica] Necesito WEATHER_KEY');
    expect(prompt).toContain('[humano @moi] Listo, está en .env');
    expect(prompt).not.toContain(FACTORY_MARKER);
  });

  it('cada rol tiene sus instrucciones', () => {
    expect(
      buildIssuePrompt(
        { ...discoveryIssue('una app de notas'), number: 1 },
        repo,
      ),
    ).toContain('DESCUBRIMIENTO');
    expect(
      buildIssuePrompt({ ...backlogReviewIssue(), number: 2 }, repo),
    ).toContain('PLANIFICADOR');
    expect(
      buildIssuePrompt({ ...backlogReviewIssue(), number: 2 }, repo),
    ).toContain('para que el trabajo no se pierda');
    expect(
      buildIssuePrompt({ ...backlogReviewIssue(), number: 2 }, repo),
    ).toContain('No uses gh ni la API de GitHub');
    expect(
      buildIssuePrompt({ number: 3, title: 'x', body: '', labels: [] }, repo),
    ).toContain('CONSTRUCTOR');
  });
});

describe('parseIssueResult', () => {
  it('rechaza JSON inválido o status desconocido', () => {
    expect(parseIssueResult('no json')).toBeNull();
    expect(parseIssueResult('{"status":"ok"}')).toBeNull();
    expect(parseIssueResult('null')).toBeNull();
  });

  it('normaliza y limita las propuestas del constructor', () => {
    const result = parseIssueResult(
      '﻿' +
        JSON.stringify({
          status: 'done',
          summary: '  hecho  ',
          nextIssues: [
            { title: 'A', body: 'a', type: 'bug', priority: 'p1' },
            { title: '', body: 'sin título' },
            { title: 'B', type: 'raro', priority: 'p9' },
            { title: 'C' },
            { title: 'D' },
          ],
        }),
    );
    expect(result?.status).toBe('done');
    expect(result?.summary).toBe('hecho');
    expect(result?.humanRequest).toBeNull();
    expect(result?.nextIssues).toHaveLength(
      IssueRole.constructorRole().maxFollowUps,
    );
    expect(result?.nextIssues[0]).toMatchObject({
      title: 'A',
      body: 'a',
      type: 'bug',
    });
    expect(result?.nextIssues[0].priority.value).toBe('p1');
    expect(result?.nextIssues[1].type).toBe('feature');
    expect(result?.nextIssues[1].priority.value).toBe('p2');
    expect(result?.nextIssues[1].role.value).toBe('constructor');
  });

  it('lee needs-human con su pedido', () => {
    const result = parseIssueResult(
      '{"status":"needs-human","summary":"x","humanRequest":"API key de Stripe"}',
    );
    expect(result?.status).toBe('needs-human');
    expect(result?.humanRequest).toBe('API key de Stripe');
    expect(result?.nextIssues).toEqual([]);
  });

  it('solo el planificador propone muchos issues y declara production-ready', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ title: `T${i}` }));
    const raw = JSON.stringify({
      status: 'done',
      nextIssues: many,
      productionReady: true,
    });

    const planner = parseIssueResult(raw, IssueRole.planner());
    expect(planner?.nextIssues).toHaveLength(IssueRole.planner().maxFollowUps);
    expect(planner?.productionReady).toBe(true);

    const constructor = parseIssueResult(raw);
    expect(constructor?.nextIssues).toHaveLength(3);
    expect(constructor?.productionReady).toBe(false);
  });

  it('descubrimiento solo abre trabajo de planificador', () => {
    const result = parseIssueResult(
      JSON.stringify({
        status: 'done',
        nextIssues: [{ title: 'Planear', role: 'constructor' }],
      }),
      IssueRole.discovery(),
    );
    expect(result?.nextIssues[0].role.value).toBe('planner');
  });
});
