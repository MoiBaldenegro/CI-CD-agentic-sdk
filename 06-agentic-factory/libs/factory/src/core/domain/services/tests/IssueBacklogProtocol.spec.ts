import {
  FACTORY_MARKER,
  type IssueCommentPrimitives,
  type IssuePrimitives,
} from '../../Issue.entity';
import { IssuePriority } from '../../value-objects/issue/IssuePriority.vo';
import { IssueRole } from '../../value-objects/issue/IssueRole.vo';
import type { ProposedIssue } from '../IssueAgentProtocol';
import {
  activeIssues,
  discoveryIssue,
  humanAnswered,
  pickNextIssue,
  planNewIssues,
  untriaged,
} from '../IssueBacklogProtocol';

const issue = (
  number: number,
  labels: string[],
  title = `Issue ${number}`,
): IssuePrimitives => ({
  number,
  title,
  body: '',
  labels,
  createdAt: '2026-11-19T00:00:00Z',
});

const comment = (
  body: string,
  fromFactory: boolean,
): IssueCommentPrimitives => ({
  author: 'moi',
  body: fromFactory ? `${body}\n\n${FACTORY_MARKER}` : body,
  createdAt: '2026-11-20T00:00:00Z',
  fromFactory,
});

const proposal = (
  title: string,
  role = IssueRole.constructorRole(),
): ProposedIssue => ({
  title,
  body: '',
  type: 'chore',
  priority: IssuePriority.from('p2'),
  role,
});

describe('pickNextIssue', () => {
  it('solo considera factory:ready y salta factory:ignore', () => {
    expect(
      pickNextIssue([issue(1, []), issue(2, ['factory:needs-human'])]),
    ).toBeNull();
    expect(
      pickNextIssue([issue(3, ['factory:ready', 'factory:ignore'])]),
    ).toBeNull();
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
      pickNextIssue([
        issue(5, ['factory:ready', 'priority:p3']),
        issue(6, ['factory:ready']),
      ])?.number,
    ).toBe(6);
  });
});

describe('triaje y estado', () => {
  it('untriaged: issues sin etiqueta factory:*', () => {
    const found = untriaged([
      issue(1, []),
      issue(2, ['type:bug']),
      issue(3, ['factory:ready']),
      issue(4, ['factory:ignore']),
    ]);
    expect(found.map((i) => i.number)).toEqual([1, 2]);
  });

  it('activeIssues: con un estado de la fábrica', () => {
    expect(
      activeIssues([issue(1, ['factory:review']), issue(2, ['type:bug'])]).map(
        (i) => i.number,
      ),
    ).toEqual([1]);
  });
});

describe('humanAnswered', () => {
  it('se retoma solo si una persona comentó después de la fábrica', () => {
    expect(humanAnswered([])).toBe(false);
    expect(humanAnswered([comment('¿Cuál es la API key?', true)])).toBe(false);
    expect(
      humanAnswered([comment('idea', false), comment('¿Cuál?', true)]),
    ).toBe(false);
    expect(
      humanAnswered([
        comment('¿Cuál?', true),
        comment('Ya la puse en .env', false),
      ]),
    ).toBe(true);
    expect(
      humanAnswered([comment('¿Cuál?', true), comment('   ', false)]),
    ).toBe(false);
  });
});

describe('planNewIssues', () => {
  const proposed = [
    proposal('Agregar Login'),
    proposal('Tests'),
    proposal('tests', IssueRole.planner()),
  ];

  it('descarta títulos ya abiertos o repetidos y etiqueta', () => {
    const planned = planNewIssues(
      proposed,
      [{ title: 'agregar  login!' }],
      20,
      3,
    );
    expect(planned.map((p) => p.title)).toEqual(['Tests']);
    expect(planned[0].labels).toEqual([
      'factory:ready',
      'type:chore',
      'priority:p2',
    ]);
    expect(planned[0].body).toContain('#3');
  });

  it('respeta el tope de issues abiertos', () => {
    expect(
      planNewIssues(proposed, [{ title: 'x' }, { title: 'y' }], 2, 1),
    ).toEqual([]);
    expect(planNewIssues(proposed, [{ title: 'x' }], 2, 1)).toHaveLength(1);
  });

  it('etiqueta el rol del planificador', () => {
    const [planned] = planNewIssues(
      [proposal('Planear', IssueRole.planner())],
      [],
      20,
      1,
    );
    expect(planned.labels).toContain('role:planner');
  });
});

describe('discoveryIssue', () => {
  it('lleva la idea, rol de descubrimiento y p0', () => {
    const created = discoveryIssue('  una app de notas  ');
    expect(created.body).toContain('una app de notas');
    expect(created.labels).toEqual([
      'factory:ready',
      'type:docs',
      'priority:p0',
      'role:discovery',
    ]);
  });
});
