import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentsModule } from './agents/agents.module';
import { ApiKeyGuard } from './api/api-key.guard';
import {
  OrchestratorController,
  ProjectsController,
  RunsController,
} from './api/controllers';
import { GitHubIssues } from './github/github-issues';
import { GitWorkspace } from './github/git-workspace';
import { OrchestratorService } from './orchestrator/orchestrator.service';
import {
  ENTITIES,
  ProjectEntity,
  RunEntity,
  RunEventEntity,
} from './persistence/entities';
import { ProjectsService } from './projects/projects.service';
import { RunsService } from './runs/runs.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        host: process.env.DB_HOST ?? '127.0.0.1',
        port: Number(process.env.DB_PORT ?? 5433),
        username: process.env.DB_USER ?? 'factory',
        password: process.env.DB_PASSWORD ?? 'factory',
        database: process.env.DB_NAME ?? 'agentic_factory',
        entities: ENTITIES,
        synchronize: (process.env.DB_SYNCHRONIZE ?? 'true') === 'true',
      }),
    }),
    TypeOrmModule.forFeature([ProjectEntity, RunEntity, RunEventEntity]),
    AgentsModule,
  ],
  controllers: [ProjectsController, RunsController, OrchestratorController],
  providers: [
    GitWorkspace,
    GitHubIssues,
    ProjectsService,
    RunsService,
    OrchestratorService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})
export class AppModule {}
