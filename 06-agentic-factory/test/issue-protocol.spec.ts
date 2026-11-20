import type { Issue } from '../src/github/github-issues';
import {
  buildIssuePrompt,
  MAX_NEXT_ISSUES,
  parseIssueResult,
  pickNextIssue,
  planNewIssues,
  RESULT_FILE,
} from '../src/orchestrator/issue-protocol';

const issue = (number: number, labels: string[], title = `Issue ${number}`): Issue => ({
  number,
  title,
  body: '',
  labels,
  createdAt: '2026-11-19T00:00:00Z',
});

describe('pickNextIssue', () => {
  it('solo considera factory:ready', () => {
    expect(pickNextIssue([issue(1, []), issue(2, ['factory:needs-human'])])).toBeNull();
  });

  it('ordena por prioridad (sin prioridad = p2) y luego por número', () => {
    const picked = pickNextIssue([
      issue(1, ['factory:ready', 'priority:p3']),
      issue(2, ['factory:ready']),
      issue(3, ['factory:ready', 'priority:p1']),
      issue(4, ['factory:ready', 'priority:p1']),
    ]);
    expect(picked?.number).toBe(3);
    expect(
      pickNextIssue([issue(5, ['factory:ready', 'priority:p3']), issue(6, ['factory:ready'])])?.number,
    ).toBe(6);
  });
});

describe('buildIssuePrompt', () => {
  it('incluye el issue, las reglas y el archivo de resultado', () => {
    const prompt = buildIssuePrompt(
      { number: 7, title: 'Agregar login', body: 'Con email' },
      { owner: 'o', name: 'r', baseBranch: 'main' },
    );
    expect(prompt).toContain('#7');
    expect(prompt).toContain('Agregar login');
    expect(prompt).toContain('Con email');
    expect(prompt).toContain(RESULT_FILE);
    expect(prompt).toContain('No hagas commit');
    expect(prompt).not.toContain('Issues abiertos');
  });

  it('lista los demás issues abiertos para no duplicarlos', () => {
    const prompt = buildIssuePrompt(
      { number: 1, title: 'Base', body: '' },
      { owner: 'o', name: 'r', baseBranch: 'main' },
      [
        { number: 1, title: 'Base' },
        { number: 2, title: 'Suma y resta' },
      ],
    );
    expect(prompt).toContain('- #2 Suma y resta');
    expect(prompt).not.toContain('- #1 Base');
  });
});

describe('parseIssueResult', () => {
  it('rechaza JSON inválido o status desconocido', () => {
    expect(parseIssueResult('no json')).toBeNull();
    expect(parseIssueResult('{"status":"ok"}')).toBeNull();
    expect(parseIssueResult('null')).toBeNull();
  });

  it('normaliza y limita las propuestas', () => {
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
            { title: 'E' },
          ],
        }),
    );
    expect(result?.status).toBe('done');
    expect(result?.summary).toBe('hecho');
    expect(result?.humanRequest).toBeNull();
    expect(result?.nextIssues).toHaveLength(MAX_NEXT_ISSUES);
    expect(result?.nextIssues[0]).toEqual({ title: 'A', body: 'a', type: 'bug', priority: 'p1' });
    expect(result?.nextIssues[1]).toEqual({ title: 'B', body: '', type: 'feature', priority: 'p2' });
  });

  it('lee needs-human con su pedido', () => {
    const result = parseIssueResult('{"status":"needs-human","summary":"x","humanRequest":"API key de Stripe"}');
    expect(result?.status).toBe('needs-human');
    expect(result?.humanRequest).toBe('API key de Stripe');
    expect(result?.nextIssues).toEqual([]);
  });
});

describe('planNewIssues', () => {
  const proposed = [
    { title: 'Agregar Login', body: 'b', type: 'feature' as const, priority: 'p1' as const },
    { title: 'Tests', body: '', type: 'chore' as const, priority: 'p2' as const },
    { title: 'tests', body: '', type: 'chore' as const, priority: 'p2' as const },
  ];

  it('descarta títulos ya abiertos o repetidos y etiqueta', () => {
    const planned = planNewIssues(proposed, [{ title: 'agregar  login!' }], 20, 3);
    expect(planned.map((p) => p.title)).toEqual(['Tests']);
    expect(planned[0].labels).toEqual(['factory:ready', 'type:chore', 'priority:p2']);
    expect(planned[0].body).toContain('#3');
  });

  it('respeta el tope de issues abiertos', () => {
    expect(planNewIssues(proposed, [{ title: 'x' }, { title: 'y' }], 2, 1)).toEqual([]);
    expect(planNewIssues(proposed, [{ title: 'x' }], 2, 1)).toHaveLength(1);
  });
});
