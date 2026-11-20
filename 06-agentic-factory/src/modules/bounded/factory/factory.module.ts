import { DynamicModule, Module } from '@nestjs/common';
import { FactoryController } from './controllers/factory.controller';
import { ProjectsController } from './controllers/projects.controller';
import { RunsController } from './controllers/runs.controller';
import { CoreModule } from './core/core.module';
import { OrchestratorScheduler } from './infrastructure/orchestrator/orchestrator.scheduler';

@Module({})
export class FactoryModule {
  static register(): DynamicModule {
    return {
      module: FactoryModule,
      imports: [CoreModule.register()],
      controllers: [FactoryController, ProjectsController, RunsController],
      providers: [OrchestratorScheduler],
    };
  }
}
