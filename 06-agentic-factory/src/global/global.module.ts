import { DynamicModule, Global, Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { resolvePersistenceDriver } from './persistence.config';

@Global()
@Module({})
export class GlobalModule {
  static register(): DynamicModule {
    const imports: DynamicModule['imports'] = [
      ConfigModule.forRoot({ isGlobal: true }),
    ];

    if (resolvePersistenceDriver() === 'postgres') {
      imports.push(DatabaseModule.register());
    }

    new Logger('GlobalModule').log(`persistence=${resolvePersistenceDriver()}`);

    return {
      module: GlobalModule,
      imports,
    };
  }
}
