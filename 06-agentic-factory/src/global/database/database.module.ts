import { DynamicModule, Module } from '@nestjs/common';
import { PostgresDbModule } from 'lib/persistence';
import { ProjectOrmEntity } from '../../modules/bounded/factory/infrastructure/persistence/project.orm-entity';
import { RunEventOrmEntity } from '../../modules/bounded/factory/infrastructure/persistence/run-event.orm-entity';
import { RunOrmEntity } from '../../modules/bounded/factory/infrastructure/persistence/run.orm-entity';

@Module({})
export class DatabaseModule {
  static register(): DynamicModule {
    return {
      module: DatabaseModule,
      imports: [
        PostgresDbModule.register({
          host: process.env.DB_HOST ?? '127.0.0.1',
          port: Number(process.env.DB_PORT ?? 5433),
          user: process.env.DB_USER ?? 'factory',
          password: process.env.DB_PASSWORD ?? 'factory',
          database: process.env.DB_NAME ?? 'agentic_factory',
          synchronize: (process.env.DB_SYNCHRONIZE ?? 'true') === 'true',
          entities: [ProjectOrmEntity, RunOrmEntity, RunEventOrmEntity],
        }),
      ],
    };
  }
}
