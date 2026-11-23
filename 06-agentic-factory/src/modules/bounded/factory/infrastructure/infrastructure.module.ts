import { DynamicModule, Logger, Module, Provider } from '@nestjs/common';
import {
  AGENT_GATEWAY,
  CONTINUOUS_INTEGRATION,
  FACTORY_EVENT_PUBLISHER,
  FACTORY_SETTINGS,
  ISSUE_TRACKER,
  PROJECT_REPOSITORY,
  PROJECT_VERIFIER,
  PROJECT_WORKSPACE,
  REPOSITORY_HOST,
  RUN_EVENT_STREAM,
  RUN_REPOSITORY,
} from 'lib/factory';
import { resolveCliAgentConfig } from '../../../../global/agent.config';
import { resolveFactorySettings } from '../../../../global/factory.config';
import { resolvePersistenceDriver } from '../../../../global/persistence.config';
import { CliAgentGateway } from './agents/cli-agent.gateway';
import { InMemoryFactoryEventBus } from './events/in-memory-factory-event-bus';
import { InMemoryRunEventStream } from './events/in-memory-run-event-stream';
import { GhCliContinuousIntegration } from './github/gh-cli-continuous-integration';
import { GhCliIssueTracker } from './github/gh-cli-issue-tracker';
import { GhCliRepositoryHost } from './github/gh-cli-repository-host';
import { InMemoryProjectRepository } from './persistence/in-memory-project.repository';
import { InMemoryRunRepository } from './persistence/in-memory-run.repository';
import { TypeOrmProjectRepository } from './persistence/typeorm-project.repository';
import { TypeOrmRunRepository } from './persistence/typeorm-run.repository';
import { FsProjectWorkspace } from './workspace/fs-project-workspace';
import { NpmProjectVerifier } from './workspace/npm-project-verifier';

const TOKENS = [
  PROJECT_REPOSITORY,
  RUN_REPOSITORY,
  AGENT_GATEWAY,
  ISSUE_TRACKER,
  CONTINUOUS_INTEGRATION,
  REPOSITORY_HOST,
  PROJECT_WORKSPACE,
  PROJECT_VERIFIER,
  FACTORY_EVENT_PUBLISHER,
  RUN_EVENT_STREAM,
  FACTORY_SETTINGS,
];

@Module({})
export class InfrastructureModule {
  static register(): DynamicModule {
    const persistence = resolvePersistenceDriver();
    const agents = resolveCliAgentConfig();
    new Logger('InfrastructureModule').log(
      `persistence=${persistence} defaultAgent=${agents.defaultKind}`,
    );

    return {
      module: InfrastructureModule,
      providers: [
        ...repositoryProviders(persistence),
        {
          provide: AGENT_GATEWAY,
          useFactory: () => new CliAgentGateway(agents),
        },
        { provide: ISSUE_TRACKER, useClass: GhCliIssueTracker },
        {
          provide: CONTINUOUS_INTEGRATION,
          useClass: GhCliContinuousIntegration,
        },
        {
          provide: REPOSITORY_HOST,
          useFactory: () => new GhCliRepositoryHost(),
        },
        {
          provide: PROJECT_WORKSPACE,
          useFactory: () => new FsProjectWorkspace(),
        },
        {
          provide: PROJECT_VERIFIER,
          useFactory: () => new NpmProjectVerifier(),
        },
        { provide: FACTORY_EVENT_PUBLISHER, useClass: InMemoryFactoryEventBus },
        { provide: RUN_EVENT_STREAM, useClass: InMemoryRunEventStream },
        { provide: FACTORY_SETTINGS, useFactory: resolveFactorySettings },
      ],
      exports: TOKENS,
    };
  }
}

function repositoryProviders(
  persistence: ReturnType<typeof resolvePersistenceDriver>,
): Provider[] {
  if (persistence === 'memory') {
    return [
      { provide: PROJECT_REPOSITORY, useClass: InMemoryProjectRepository },
      { provide: RUN_REPOSITORY, useClass: InMemoryRunRepository },
    ];
  }

  return [
    { provide: PROJECT_REPOSITORY, useClass: TypeOrmProjectRepository },
    { provide: RUN_REPOSITORY, useClass: TypeOrmRunRepository },
  ];
}
