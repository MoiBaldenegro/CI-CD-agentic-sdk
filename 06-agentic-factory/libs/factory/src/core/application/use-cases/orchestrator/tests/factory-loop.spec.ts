import type { StoredRunEvent } from '../../../../domain/AgentEvent';
import {
  FACTORY_MARKER,
  type IssueCommentPrimitives,
  type IssuePrimitives,
  type NewIssuePrimitives,
} from '../../../../domain/Issue.entity';
import {
  Project,
  type ProjectPrimitives,
} from '../../../../domain/Project.entity';
import type { RunPrimitives } from '../../../../domain/Run.entity';
import type {
  AgentGateway,
  AgentSessionOutcome,
} from '../../../../domain/outbound/AgentGateway.port';
import type { FactoryEventPublisher } from '../../../../domain/outbound/FactoryEventPublisher.port';
import type { IssueTracker } from '../../../../domain/outbound/IssueTracker.port';
import type { ProjectRepository } from '../../../../domain/outbound/ProjectRepository.port';
import type {
  ProjectVerifier,
  VerifyResult,
} from '../../../../domain/outbound/ProjectVerifier.port';
import type { ProjectWorkspace } from '../../../../domain/outbound/ProjectWorkspace.port';
import type {
  PublishResult,
  RepositoryHost,
} from '../../../../domain/outbound/RepositoryHost.port';
import type { RunEventStream } from '../../../../domain/outbound/RunEventStream.port';
import type {
  RateLimitSnapshot,
  RunRepository,
} from '../../../../domain/outbound/RunRepository.port';
import { IssueBoardService } from '../../../../domain/services/IssueBoardService';
import { ProjectPersistenceService } from '../../../../domain/services/ProjectPersistenceService';
import { RunExecutionService } from '../../../../domain/services/RunExecutionService';
import { AgentKind } from '../../../../domain/value-objects/agent/AgentKind.vo';
import type { IssueStatus } from '../../../../domain/value-objects/issue/IssueStatus.vo';
import { ProjectName } from '../../../../domain/value-objects/project/ProjectName.vo';
import { ProjectPhase } from '../../../../domain/value-objects/project/ProjectPhase.vo';
import { RepositoryRef } from '../../../../domain/value-objects/project/RepositoryRef.vo';
import type { FactorySettings } from '../../../FactorySettings';
import { ConcludeIssueRunUseCase } from '../ConcludeIssueRun.use-case';
import { GetRateLimitPauseUseCase } from '../GetRateLimitPause.use-case';
import { RunOrchestratorTickUseCase } from '../RunOrchestratorTick.use-case';

// Dobles en memoria de cada puerto.

type MutableIssue = {
  -readonly [K in keyof IssuePrimitives]: IssuePrimitives[K];
};

class FakeTracker implements IssueTracker {
  readonly open = new Map<number, MutableIssue>();
  readonly closed: number[] = [];
  readonly comments_ = new Map<number, IssueCommentPrimitives[]>();
  private next = 1;

  add(title: string, labels: string[]): number {
    const number = this.next++;
    this.open.set(number, { number, title, body: '', labels, createdAt: '' });
    return number;
  }
  async ensureLabels(): Promise<void> {}
  async listOpen(): Promise<IssuePrimitives[]> {
    return [...this.open.values()].map((issue) => ({
      ...issue,
      labels: [...issue.labels],
    }));
  }
  async setStatus(
    _: RepositoryRef,
    issue: Pick<IssuePrimitives, 'number'>,
    status: IssueStatus,
  ): Promise<void> {
    const current = this.open.get(issue.number)!;
    current.labels = [
      ...current.labels.filter(
        (l) => !l.startsWith('factory:') || l === 'factory:ignore',
      ),
      status.label,
    ];
  }
  async comment(_: RepositoryRef, number: number, body: string): Promise<void> {
    this.push(number, `${body}\n\n${FACTORY_MARKER}`, true);
  }
  async humanComment(
    _: RepositoryRef,
    number: number,
    body: string,
  ): Promise<void> {
    this.push(number, body, false);
  }
  async comments(
    _: RepositoryRef,
    number: number,
  ): Promise<IssueCommentPrimitives[]> {
    return this.comments_.get(number) ?? [];
  }
  async close(
    _: RepositoryRef,
    issue: Pick<IssuePrimitives, 'number'>,
  ): Promise<void> {
    this.open.delete(issue.number);
    this.closed.push(issue.number);
  }
  async create(_: RepositoryRef, issue: NewIssuePrimitives): Promise<number> {
    const number = this.add(issue.title, issue.labels);
    this.open.get(number)!.body = issue.body;
    return number;
  }
  status(number: number): string | undefined {
    return this.open.get(number)?.labels.find((l) => l.startsWith('factory:'));
  }
  lastComment(number: number): string {
    return this.comments_.get(number)?.at(-1)?.body ?? '';
  }
  private push(number: number, body: string, fromFactory: boolean) {
    const list = this.comments_.get(number) ?? [];
    list.push({
      author: fromFactory ? 'fabrica' : 'moi',
      body,
      createdAt: '',
      fromFactory,
    });
    this.comments_.set(number, list);
  }
}

class FakeProjects implements ProjectRepository {
  readonly items = new Map<string, ProjectPrimitives>();
  async save(project: ProjectPrimitives) {
    this.items.set(project.slug, structuredClone(project));
  }
  async getBySlug(slug: string) {
    return this.items.has(slug) ? structuredClone(this.items.get(slug)!) : null;
  }
  async existsBySlug(slug: string) {
    return this.items.has(slug);
  }
  async findAll() {
    return [...this.items.values()];
  }
  async findWithAutopilot() {
    return [...this.items.values()].filter((p) => p.autopilot);
  }
}

class FakeRuns implements RunRepository {
  readonly runs = new Map<string, RunPrimitives>();
  rateLimit: RateLimitSnapshot | null = null;
  async save(run: RunPrimitives) {
    this.runs.set(run.id, structuredClone(run));
  }
  async getById(id: string) {
    return this.runs.get(id) ?? null;
  }
  private sorted(filter: (run: RunPrimitives) => boolean) {
    return [...this.runs.values()]
      .filter(filter)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }
  async findByProject(projectId: string, take: number) {
    return this.sorted((r) => r.projectId === projectId).slice(0, take);
  }
  async findByIssue(projectId: string, issueNumber: number, take: number) {
    return this.sorted(
      (r) => r.projectId === projectId && r.issueNumber === issueNumber,
    ).slice(0, take);
  }
  async findRunning() {
    return this.sorted((r) => r.status === 'running');
  }
  async hasRunning(projectId: string) {
    return (
      this.sorted((r) => r.projectId === projectId && r.status === 'running')
        .length > 0
    );
  }
  async countStartedSince() {
    return 0;
  }
  async startTimesSince() {
    return [];
  }
  async interruptRunning() {
    return 0;
  }
  async appendEvent(_: string, __: StoredRunEvent) {}
  async eventsAfter() {
    return [];
  }
  async latestRateLimit() {
    return this.rateLimit;
  }
  async latestAgentUnavailable(agent: string) {
    const [latest] = this.sorted(
      (r) => r.agent === agent && r.outcome === 'agent-unavailable',
    );
    return latest?.finishedAt ?? null;
  }
}

class FakeWorkspace implements ProjectWorkspace {
  result: string | null = null;
  files = new Map<string, string>();
  resolve(directory: string) {
    return `/work/${directory}`;
  }
  async isEmpty() {
    return true;
  }
  async prepare() {}
  async readPhase() {
    return null;
  }
  async readSecrets() {
    return new Map<string, string>();
  }
  async writeSecret() {}
  async clearResult() {}
  async takeResult() {
    const result = this.result;
    this.result = null;
    return result;
  }
  async readFile(_: string, path: string) {
    return this.files.get(path) ?? null;
  }
}

/** El agente "escribe" el resultado que se le indique. */
class FakeAgents implements AgentGateway {
  readonly defaultKind = AgentKind.from('opencode');
  prompts: string[] = [];
  constructor(
    private readonly workspace: FakeWorkspace,
    public script: {
      ok: boolean;
      result?: object | null;
      stalled?: boolean;
    } = { ok: true },
  ) {}
  defaultModel() {
    return null;
  }
  async runSession(
    _: AgentKind,
    request: { prompt: string },
  ): Promise<AgentSessionOutcome> {
    this.prompts.push(request.prompt);
    if (this.script.result)
      this.workspace.result = JSON.stringify(this.script.result);
    return {
      ok: this.script.ok,
      text: 'listo',
      sessionId: 's1',
      costUsd: null,
      error: this.script.ok ? null : 'boom',
      timedOut: false,
      stalled: this.script.stalled ?? false,
    };
  }
}

class FakeHost implements RepositoryHost {
  publishResult: PublishResult = {
    commitSha: 'abc1234',
    changed: true,
    foreignAuthors: [],
    secrets: [],
  };
  async defaultOwner() {
    return 'o';
  }
  async ensureRepository() {
    return { url: 'u', created: true };
  }
  async sync() {}
  async headSha() {
    return 'start';
  }
  readonly messages: string[] = [];
  async publish(_: string, __: RepositoryRef, message: string) {
    this.messages.push(message);
    return this.publishResult;
  }
}

class FakeVerifier implements ProjectVerifier {
  result: VerifyResult = {
    ran: true,
    ok: true,
    command: 'npm test',
    output: 'ok',
  };
  async verify() {
    return this.result;
  }
}

const noStream: RunEventStream = {
  open() {},
  push() {},
  close() {},
  subscribe: () => null,
};
const events: FactoryEventPublisher = {
  emit() {},
  subscribe: () => () => {},
  latest: () => [],
};

const settings: FactorySettings = {
  githubEnabled: true,
  orchestrator: {
    enabled: true,
    pollMs: 60_000,
    maxConcurrent: 2,
    maxRunsPerProjectPerDay: 20,
    maxOpenIssues: 20,
    rateLimitPauseAt: 0.9,
    maxAttempts: 2,
    maxIdleRuns: 3,
    autoTriage: true,
    agentCooldownMs: 30 * 60_000,
  },
};

function setup(phase = ProjectPhase.building()) {
  const tracker = new FakeTracker();
  const projects = new FakeProjects();
  const runs = new FakeRuns();
  const workspace = new FakeWorkspace();
  const agents = new FakeAgents(workspace);
  const host = new FakeHost();
  const verifier = new FakeVerifier();

  const persistence = new ProjectPersistenceService(projects);
  const board = new IssueBoardService(tracker, events);
  const execution = new RunExecutionService(
    runs,
    agents,
    host,
    workspace,
    verifier,
    noStream,
    events,
  );
  const pause = new GetRateLimitPauseUseCase(runs, settings);
  const conclude = new ConcludeIssueRunUseCase(
    persistence,
    board,
    execution,
    runs,
    workspace,
    events,
    settings,
  );
  const tick = new RunOrchestratorTickUseCase(
    persistence,
    board,
    execution,
    runs,
    pause,
    conclude,
    events,
    settings,
  );

  // Espera a que termine el cierre que la vuelta lanza en segundo plano.
  let concluding: Promise<void> | null = null;
  const original = conclude.execute.bind(conclude);
  conclude.execute = (...args) => (concluding = original(...args));
  const round = async () => {
    concluding = null;
    const actions = await tick.execute();
    for (
      let i = 0;
      i < 100 && actions.some((a) => a.action === 'started') && !concluding;
      i++
    ) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    await concluding;
    return actions;
  };

  const project = Project.create({
    name: ProjectName.from('Demo'),
    repository: RepositoryRef.from('o', 'demo'),
    phase,
    autopilot: true,
  });
  void projects.save(project);
  const current = () => projects.items.get('demo')!;

  return { tracker, runs, workspace, agents, host, verifier, round, current };
}

describe('bucle de la fábrica', () => {
  it('toma el issue listo, publica y abre los siguientes', async () => {
    const f = setup();
    const n = f.tracker.add('Sumar', ['factory:ready']);
    f.agents.script = {
      ok: true,
      result: {
        status: 'done',
        summary: 'sumé',
        nextIssues: [{ title: 'Restar', priority: 'p1' }],
      },
    };

    const actions = await f.round();

    expect(actions.map((a) => a.action)).toContain('started');
    expect(f.tracker.closed).toEqual([n]);
    expect(f.tracker.lastComment(n)).toContain('Commit: abc1234');
    const next = [...f.tracker.open.values()].find((i) => i.title === 'Restar');
    expect(next?.labels).toEqual([
      'factory:ready',
      'type:feature',
      'priority:p1',
    ]);
    expect([...f.runs.runs.values()][0].outcome).toBe('done');
  });

  it('pausa para el humano y retoma cuando responde', async () => {
    const f = setup();
    const n = f.tracker.add('Clima', ['factory:ready']);
    f.agents.script = {
      ok: true,
      result: {
        status: 'needs-human',
        summary: 'x',
        humanRequest: 'Falta WEATHER_KEY',
      },
    };

    await f.round();
    expect(f.tracker.status(n)).toBe('factory:needs-human');
    expect(f.tracker.lastComment(n)).toContain('Falta WEATHER_KEY');

    // Sin respuesta humana no se retoma.
    f.agents.script = {
      ok: true,
      result: { status: 'done', summary: 'hecho' },
    };
    await f.round();
    expect(f.tracker.status(n)).toBe('factory:needs-human');

    await f.tracker.humanComment(
      RepositoryRef.from('o', 'demo'),
      n,
      'Ya está en .env',
    );
    const actions = await f.round();
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['resumed', 'started']),
    );
    expect(f.tracker.closed).toEqual([n]);
    expect(f.agents.prompts.at(-1)).toContain('[humano @moi] Ya está en .env');
  });

  it('reintenta fallos y luego pide ayuda humana', async () => {
    const f = setup();
    const n = f.tracker.add('Roto', ['factory:ready']);
    f.agents.script = { ok: true, result: { status: 'done', summary: 'x' } };
    f.verifier.result = {
      ran: true,
      ok: false,
      command: 'npm test',
      output: 'rojo',
    };

    await f.round();
    expect(f.tracker.status(n)).toBe('factory:ready');
    expect(f.tracker.lastComment(n)).toContain('Intento 1 de 2');

    await f.round();
    expect(f.tracker.status(n)).toBe('factory:needs-human');
    expect(f.tracker.lastComment(n)).toContain('2 intentos seguidos fallaron');
  });

  it('si el agente no responde, el issue vuelve a la cola sin contar intento y el agente se enfría', async () => {
    const f = setup();
    const n = f.tracker.add('Algo', ['factory:ready']);
    f.agents.script = { ok: false, stalled: true };

    for (let i = 0; i < 3; i++) await f.round();

    // Solo una corrida: las vueltas siguientes respetan el enfriamiento.
    expect(f.agents.prompts).toHaveLength(1);
    expect(f.tracker.status(n)).toBe('factory:ready');
    expect(f.tracker.lastComment(n)).not.toContain('Intento');
    expect([...f.runs.runs.values()][0].outcome).toBe('agent-unavailable');
    const actions = await f.round();
    expect(actions.find((a) => a.action === 'skipped')?.detail).toContain(
      'opencode no respondió',
    );
  });

  it('secretos en el diff: no se publica y va al humano', async () => {
    const f = setup();
    const n = f.tracker.add('Token', ['factory:ready']);
    f.agents.script = { ok: true, result: { status: 'done', summary: 'x' } };
    f.host.publishResult = {
      commitSha: null,
      changed: true,
      foreignAuthors: [],
      secrets: [{ file: 'src/a.js', kind: 'GitHub token' }],
    };

    await f.round();
    expect(f.tracker.status(n)).toBe('factory:needs-human');
    expect(f.tracker.lastComment(n)).toContain('Push bloqueado');
  });

  it('triaje: toma issues abiertos por personas', async () => {
    const f = setup();
    const n = f.tracker.add('Bug de una persona', ['type:bug']);
    f.agents.script = {
      ok: true,
      result: { status: 'done', summary: 'arreglado' },
    };

    const actions = await f.round();
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['triaged', 'started']),
    );
    expect(f.tracker.closed).toEqual([n]);
  });

  it('descubrimiento → planning → building', async () => {
    const f = setup(ProjectPhase.discovery());
    f.tracker.add('Definir', ['factory:ready', 'role:discovery']);
    f.agents.script = {
      ok: true,
      result: {
        status: 'done',
        summary: 'visión',
        nextIssues: [{ title: 'Planear', role: 'constructor' }],
      },
    };

    await f.round();
    expect(f.current().phase).toBe('planning');
    expect(f.host.messages).toContain('chore(factory): fase planning');
    const plan = [...f.tracker.open.values()].find(
      (i) => i.title === 'Planear',
    );
    expect(plan?.labels).toContain('role:planner');

    f.agents.script = {
      ok: true,
      result: {
        status: 'done',
        summary: 'backlog',
        nextIssues: [{ title: 'Esqueleto' }],
      },
    };
    await f.round();
    expect(f.current().phase).toBe('building');
    expect(f.agents.prompts.at(-1)).toContain('PLANIFICADOR');
  });

  it('backlog vacío en building: despierta al planificador una vez', async () => {
    const f = setup();
    const first = await f.round();
    expect(first.map((a) => a.action)).toEqual(['planned']);
    const review = [...f.tracker.open.values()][0];
    expect(review.labels).toContain('role:planner');
  });

  it('production-ready con checklist en verde pasa a mantenimiento', async () => {
    const f = setup();
    f.tracker.add('Revisar', ['factory:ready', 'role:planner']);
    f.workspace.files.set('README.md', 'x'.repeat(300));
    f.workspace.files.set('docs/vision.md', '# visión');
    f.agents.script = {
      ok: true,
      result: { status: 'done', summary: 'listo', productionReady: true },
    };

    await f.round();
    expect(f.current().phase).toBe('maintenance');
    expect(f.host.messages.at(-1)).toBe('chore(factory): fase maintenance');

    // En mantenimiento no se despierta al planificador.
    expect((await f.round()).map((a) => a.action)).toEqual([]);
  });

  it('production-ready con checklist en rojo abre un p0', async () => {
    const f = setup();
    f.tracker.add('Revisar', ['factory:ready', 'role:planner']);
    f.agents.script = {
      ok: true,
      result: { status: 'done', summary: 'listo', productionReady: true },
    };

    await f.round();
    expect(f.current().phase).toBe('building');
    const fix = [...f.tracker.open.values()].find(
      (i) => i.title === 'Cumplir el checklist production-ready',
    );
    expect(fix?.labels).toContain('priority:p0');
  });

  it('pausa la suscripción de Claude solo para proyectos con Claude Code', async () => {
    const f = setup();
    f.runs.rateLimit = {
      utilization: 0.95,
      resetsAt: Date.now() / 1000 + 3600,
      status: 'allowed_warning',
    };
    f.tracker.add('Algo', ['factory:ready']);
    f.agents.script = { ok: true, result: { status: 'done', summary: 'ok' } };

    // El agente por defecto del doble es opencode: no se pausa.
    expect((await f.round()).map((a) => a.action)).toContain('started');

    f.current().agent = 'claude-code';
    f.tracker.add('Otra', ['factory:ready']);
    const actions = await f.round();
    expect(actions.find((a) => a.action === 'skipped')?.detail).toContain(
      'Ventana de Claude al 95%',
    );
  });
});
