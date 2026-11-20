import { DynamicModule, Module } from '@nestjs/common';
import {
  AGENT_GATEWAY,
  CONTINUOUS_INTEGRATION,
  FACTORY_EVENT_PUBLISHER,
  FACTORY_SETTINGS,
  FactoryCoreModule,
  ISSUE_TRACKER,
  PROJECT_REPOSITORY,
  PROJECT_VERIFIER,
  PROJECT_WORKSPACE,
  REPOSITORY_HOST,
  RUN_EVENT_STREAM,
  RUN_REPOSITORY,
  type AgentGateway,
  type ContinuousIntegration,
  type FactoryEventPublisher,
  type FactorySettings,
  type IssueTracker,
  type ProjectRepository,
  type ProjectVerifier,
  type ProjectWorkspace,
  type RepositoryHost,
  type RunEventStream,
  type RunRepository,
} from 'lib/factory';
import { InfrastructureModule } from '../infrastructure/infrastructure.module';

@Module({})
export class CoreModule {
  static register(): DynamicModule {
    const infrastructure = InfrastructureModule.register();

    return {
      module: CoreModule,
      imports: [
        infrastructure,
        FactoryCoreModule.registerAsync({
          imports: [infrastructure],
          inject: [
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
          ],
          useFactory: (
            projectRepository: ProjectRepository,
            runRepository: RunRepository,
            agentGateway: AgentGateway,
            issueTracker: IssueTracker,
            continuousIntegration: ContinuousIntegration,
            repositoryHost: RepositoryHost,
            projectWorkspace: ProjectWorkspace,
            projectVerifier: ProjectVerifier,
            eventPublisher: FactoryEventPublisher,
            runEventStream: RunEventStream,
            settings: FactorySettings,
          ) => ({
            projectRepository,
            runRepository,
            agentGateway,
            issueTracker,
            continuousIntegration,
            repositoryHost,
            projectWorkspace,
            projectVerifier,
            eventPublisher,
            runEventStream,
            settings,
          }),
        }),
      ],
      // Los controladores leen los streams en vivo directamente del adapter.
      exports: [FactoryCoreModule, infrastructure],
    };
  }
}
