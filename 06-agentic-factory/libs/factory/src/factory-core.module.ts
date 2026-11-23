import { DynamicModule, Module, Provider } from '@nestjs/common';
import type { FactorySettings } from './core/application/FactorySettings.js';
import { OrchestratorApplicationService } from './core/application/services/OrchestratorApplicationService.js';
import { ProjectApplicationService } from './core/application/services/ProjectApplicationService.js';
import { RunApplicationService } from './core/application/services/RunApplicationService.js';
import { CreateProjectIssueUseCase } from './core/application/use-cases/issues/CreateProjectIssue.use-case.js';
import { GetIssueCommentsUseCase } from './core/application/use-cases/issues/GetIssueComments.use-case.js';
import { ListProjectIssuesUseCase } from './core/application/use-cases/issues/ListProjectIssues.use-case.js';
import { CloseIssueUseCase } from './core/application/use-cases/issues/CloseIssue.use-case.js';
import { ResumeIssueUseCase } from './core/application/use-cases/issues/ResumeIssue.use-case.js';
import { ConcludeIssueRunUseCase } from './core/application/use-cases/orchestrator/ConcludeIssueRun.use-case.js';
import { GetFactoryStateUseCase } from './core/application/use-cases/orchestrator/GetFactoryState.use-case.js';
import { GetInboxUseCase } from './core/application/use-cases/orchestrator/GetInbox.use-case.js';
import { GetRateLimitPauseUseCase } from './core/application/use-cases/orchestrator/GetRateLimitPause.use-case.js';
import { RunOrchestratorTickUseCase } from './core/application/use-cases/orchestrator/RunOrchestratorTick.use-case.js';
import { WatchContinuousIntegrationUseCase } from './core/application/use-cases/orchestrator/WatchContinuousIntegration.use-case.js';
import { CreateProjectUseCase } from './core/application/use-cases/projects/CreateProject.use-case.js';
import { CreateProjectFromIdeaUseCase } from './core/application/use-cases/projects/CreateProjectFromIdea.use-case.js';
import { GetProjectUseCase } from './core/application/use-cases/projects/GetProject.use-case.js';
import { ListProjectSecretsUseCase } from './core/application/use-cases/projects/ListProjectSecrets.use-case.js';
import { ListProjectsUseCase } from './core/application/use-cases/projects/ListProjects.use-case.js';
import { SetProjectSecretUseCase } from './core/application/use-cases/projects/SetProjectSecret.use-case.js';
import { UpdateProjectUseCase } from './core/application/use-cases/projects/UpdateProject.use-case.js';
import { CancelRunUseCase } from './core/application/use-cases/runs/CancelRun.use-case.js';
import { GetRunUseCase } from './core/application/use-cases/runs/GetRun.use-case.js';
import { GetRunEventsUseCase } from './core/application/use-cases/runs/GetRunEvents.use-case.js';
import { InterruptStaleRunsUseCase } from './core/application/use-cases/runs/InterruptStaleRuns.use-case.js';
import { ListProjectRunsUseCase } from './core/application/use-cases/runs/ListProjectRuns.use-case.js';
import { StartRunUseCase } from './core/application/use-cases/runs/StartRun.use-case.js';
import type { AgentGateway } from './core/domain/outbound/AgentGateway.port.js';
import type { ContinuousIntegration } from './core/domain/outbound/ContinuousIntegration.port.js';
import type { FactoryEventPublisher } from './core/domain/outbound/FactoryEventPublisher.port.js';
import type { IssueTracker } from './core/domain/outbound/IssueTracker.port.js';
import type { ProjectRepository } from './core/domain/outbound/ProjectRepository.port.js';
import type { ProjectVerifier } from './core/domain/outbound/ProjectVerifier.port.js';
import type { ProjectWorkspace } from './core/domain/outbound/ProjectWorkspace.port.js';
import type { RepositoryHost } from './core/domain/outbound/RepositoryHost.port.js';
import type { RunEventStream } from './core/domain/outbound/RunEventStream.port.js';
import type { RunRepository } from './core/domain/outbound/RunRepository.port.js';
import { IssueBoardService } from './core/domain/services/IssueBoardService.js';
import { ProjectPersistenceService } from './core/domain/services/ProjectPersistenceService.js';
import { RunExecutionService } from './core/domain/services/RunExecutionService.js';

export interface FactoryCoreModuleOptions {
  projectRepository: ProjectRepository;
  runRepository: RunRepository;
  agentGateway: AgentGateway;
  issueTracker: IssueTracker;
  continuousIntegration: ContinuousIntegration;
  repositoryHost: RepositoryHost;
  projectWorkspace: ProjectWorkspace;
  projectVerifier: ProjectVerifier;
  eventPublisher: FactoryEventPublisher;
  runEventStream: RunEventStream;
  settings: FactorySettings;
}

export interface FactoryCoreModuleAsyncOptions {
  imports?: DynamicModule['imports'];
  inject?: any[];
  useFactory: (
    ...args: any[]
  ) => FactoryCoreModuleOptions | Promise<FactoryCoreModuleOptions>;
}

const CORE_OPTIONS = Symbol('FACTORY_CORE_OPTIONS');

const exportedProviders = [
  ProjectApplicationService,
  RunApplicationService,
  OrchestratorApplicationService,
];

type Options = FactoryCoreModuleOptions;

/** Provider de una clase construida a partir de otras ya registradas. */
function factory<T>(
  provide: abstract new (...args: any[]) => T,
  inject: any[],
  build: (...deps: any[]) => T,
): Provider {
  return { provide, useFactory: build, inject };
}

function createProviders(): Provider[] {
  return [
    // Servicios de dominio
    factory(
      ProjectPersistenceService,
      [CORE_OPTIONS],
      (o: Options) => new ProjectPersistenceService(o.projectRepository),
    ),
    factory(
      IssueBoardService,
      [CORE_OPTIONS],
      (o: Options) => new IssueBoardService(o.issueTracker, o.eventPublisher),
    ),
    factory(
      RunExecutionService,
      [CORE_OPTIONS],
      (o: Options) =>
        new RunExecutionService(
          o.runRepository,
          o.agentGateway,
          o.repositoryHost,
          o.projectWorkspace,
          o.projectVerifier,
          o.runEventStream,
          o.eventPublisher,
        ),
    ),

    // Proyectos
    factory(
      CreateProjectUseCase,
      [CORE_OPTIONS, ProjectPersistenceService, IssueBoardService],
      (
        o: Options,
        persistence: ProjectPersistenceService,
        board: IssueBoardService,
      ) =>
        new CreateProjectUseCase(
          persistence,
          board,
          o.repositoryHost,
          o.projectWorkspace,
          o.eventPublisher,
          o.settings,
        ),
    ),
    factory(
      CreateProjectFromIdeaUseCase,
      [CreateProjectUseCase, IssueBoardService],
      (create: CreateProjectUseCase, board: IssueBoardService) =>
        new CreateProjectFromIdeaUseCase(create, board),
    ),
    factory(
      GetProjectUseCase,
      [ProjectPersistenceService],
      (persistence: ProjectPersistenceService) =>
        new GetProjectUseCase(persistence),
    ),
    factory(
      ListProjectsUseCase,
      [ProjectPersistenceService],
      (persistence: ProjectPersistenceService) =>
        new ListProjectsUseCase(persistence),
    ),
    factory(
      UpdateProjectUseCase,
      [CORE_OPTIONS, ProjectPersistenceService, RunExecutionService],
      (
        o: Options,
        persistence: ProjectPersistenceService,
        execution: RunExecutionService,
      ) => new UpdateProjectUseCase(persistence, o.eventPublisher, execution),
    ),
    factory(
      ListProjectSecretsUseCase,
      [CORE_OPTIONS, ProjectPersistenceService],
      (o: Options, persistence: ProjectPersistenceService) =>
        new ListProjectSecretsUseCase(persistence, o.projectWorkspace),
    ),
    factory(
      SetProjectSecretUseCase,
      [CORE_OPTIONS, ProjectPersistenceService],
      (o: Options, persistence: ProjectPersistenceService) =>
        new SetProjectSecretUseCase(
          persistence,
          o.projectWorkspace,
          o.eventPublisher,
        ),
    ),

    // Issues
    factory(
      ListProjectIssuesUseCase,
      [ProjectPersistenceService, IssueBoardService],
      (persistence: ProjectPersistenceService, board: IssueBoardService) =>
        new ListProjectIssuesUseCase(persistence, board),
    ),
    factory(
      CreateProjectIssueUseCase,
      [ProjectPersistenceService, IssueBoardService],
      (persistence: ProjectPersistenceService, board: IssueBoardService) =>
        new CreateProjectIssueUseCase(persistence, board),
    ),
    factory(
      GetIssueCommentsUseCase,
      [ProjectPersistenceService, IssueBoardService],
      (persistence: ProjectPersistenceService, board: IssueBoardService) =>
        new GetIssueCommentsUseCase(persistence, board),
    ),
    factory(
      ResumeIssueUseCase,
      [ProjectPersistenceService, IssueBoardService],
      (persistence: ProjectPersistenceService, board: IssueBoardService) =>
        new ResumeIssueUseCase(persistence, board),
    ),
    factory(
      CloseIssueUseCase,
      [ProjectPersistenceService, IssueBoardService],
      (persistence: ProjectPersistenceService, board: IssueBoardService) =>
        new CloseIssueUseCase(persistence, board),
    ),

    // Corridas
    factory(
      StartRunUseCase,
      [ProjectPersistenceService, RunExecutionService],
      (
        persistence: ProjectPersistenceService,
        execution: RunExecutionService,
      ) => new StartRunUseCase(persistence, execution),
    ),
    factory(
      GetRunUseCase,
      [CORE_OPTIONS],
      (o: Options) => new GetRunUseCase(o.runRepository),
    ),
    factory(
      ListProjectRunsUseCase,
      [CORE_OPTIONS, ProjectPersistenceService],
      (o: Options, persistence: ProjectPersistenceService) =>
        new ListProjectRunsUseCase(persistence, o.runRepository),
    ),
    factory(
      GetRunEventsUseCase,
      [CORE_OPTIONS, GetRunUseCase],
      (o: Options, getRun: GetRunUseCase) =>
        new GetRunEventsUseCase(getRun, o.runRepository),
    ),
    factory(
      CancelRunUseCase,
      [RunExecutionService],
      (execution: RunExecutionService) => new CancelRunUseCase(execution),
    ),
    factory(
      InterruptStaleRunsUseCase,
      [RunExecutionService],
      (execution: RunExecutionService) =>
        new InterruptStaleRunsUseCase(execution),
    ),

    // Orquestador
    factory(
      GetRateLimitPauseUseCase,
      [CORE_OPTIONS],
      (o: Options) => new GetRateLimitPauseUseCase(o.runRepository, o.settings),
    ),
    factory(
      ConcludeIssueRunUseCase,
      [
        CORE_OPTIONS,
        ProjectPersistenceService,
        IssueBoardService,
        RunExecutionService,
      ],
      (
        o: Options,
        persistence: ProjectPersistenceService,
        board: IssueBoardService,
        execution: RunExecutionService,
      ) =>
        new ConcludeIssueRunUseCase(
          persistence,
          board,
          execution,
          o.runRepository,
          o.projectWorkspace,
          o.eventPublisher,
          o.settings,
        ),
    ),
    factory(
      WatchContinuousIntegrationUseCase,
      [CORE_OPTIONS, IssueBoardService],
      (o: Options, board: IssueBoardService) =>
        new WatchContinuousIntegrationUseCase(o.continuousIntegration, board),
    ),
    factory(
      RunOrchestratorTickUseCase,
      [
        CORE_OPTIONS,
        ProjectPersistenceService,
        IssueBoardService,
        RunExecutionService,
        GetRateLimitPauseUseCase,
        ConcludeIssueRunUseCase,
        WatchContinuousIntegrationUseCase,
      ],
      (
        o: Options,
        persistence: ProjectPersistenceService,
        board: IssueBoardService,
        execution: RunExecutionService,
        pause: GetRateLimitPauseUseCase,
        conclude: ConcludeIssueRunUseCase,
        watchCi: WatchContinuousIntegrationUseCase,
      ) =>
        new RunOrchestratorTickUseCase(
          persistence,
          board,
          execution,
          o.runRepository,
          pause,
          conclude,
          o.eventPublisher,
          o.settings,
          watchCi,
        ),
    ),
    factory(
      GetFactoryStateUseCase,
      [CORE_OPTIONS, ProjectPersistenceService, GetRateLimitPauseUseCase],
      (
        o: Options,
        persistence: ProjectPersistenceService,
        pause: GetRateLimitPauseUseCase,
      ) =>
        new GetFactoryStateUseCase(
          persistence,
          o.runRepository,
          pause,
          o.eventPublisher,
          o.settings,
        ),
    ),
    factory(
      GetInboxUseCase,
      [ProjectPersistenceService, IssueBoardService],
      (persistence: ProjectPersistenceService, board: IssueBoardService) =>
        new GetInboxUseCase(persistence, board),
    ),

    // Servicios de aplicación
    factory(
      ProjectApplicationService,
      [
        CreateProjectUseCase,
        CreateProjectFromIdeaUseCase,
        GetProjectUseCase,
        ListProjectsUseCase,
        UpdateProjectUseCase,
        ListProjectSecretsUseCase,
        SetProjectSecretUseCase,
        ListProjectIssuesUseCase,
        CreateProjectIssueUseCase,
        GetIssueCommentsUseCase,
        ResumeIssueUseCase,
        CloseIssueUseCase,
      ],
      (...useCases: ConstructorParameters<typeof ProjectApplicationService>) =>
        new ProjectApplicationService(...useCases),
    ),
    factory(
      RunApplicationService,
      [
        StartRunUseCase,
        GetRunUseCase,
        ListProjectRunsUseCase,
        GetRunEventsUseCase,
        CancelRunUseCase,
        InterruptStaleRunsUseCase,
      ],
      (...useCases: ConstructorParameters<typeof RunApplicationService>) =>
        new RunApplicationService(...useCases),
    ),
    factory(
      OrchestratorApplicationService,
      [
        CORE_OPTIONS,
        RunOrchestratorTickUseCase,
        GetRateLimitPauseUseCase,
        GetFactoryStateUseCase,
        GetInboxUseCase,
        RunExecutionService,
      ],
      (
        o: Options,
        tick: RunOrchestratorTickUseCase,
        pause: GetRateLimitPauseUseCase,
        state: GetFactoryStateUseCase,
        inbox: GetInboxUseCase,
        execution: RunExecutionService,
      ) =>
        new OrchestratorApplicationService(
          tick,
          pause,
          state,
          inbox,
          execution,
          o.settings,
        ),
    ),
  ];
}

@Module({})
export class FactoryCoreModule {
  static register(options: FactoryCoreModuleOptions): DynamicModule {
    return {
      module: FactoryCoreModule,
      providers: [
        { provide: CORE_OPTIONS, useValue: options },
        ...createProviders(),
      ],
      exports: exportedProviders,
    };
  }

  static registerAsync(options: FactoryCoreModuleAsyncOptions): DynamicModule {
    return {
      module: FactoryCoreModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: CORE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        ...createProviders(),
      ],
      exports: exportedProviders,
    };
  }
}
