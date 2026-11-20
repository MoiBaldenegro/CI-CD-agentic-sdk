import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { GlobalModule } from './global/global.module';
import { FactoryModule } from './modules/bounded/factory/factory.module';
import { ApiKeyGuard } from './shared/auth/api-key.guard';
import { DomainExceptionFilter } from './shared/filters/domain-exception.filter';

@Module({
  imports: [GlobalModule.register(), FactoryModule.register()],
  providers: [
    {
      provide: APP_FILTER,
      useClass: DomainExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ApiKeyGuard,
    },
  ],
})
export class AppModule {}
