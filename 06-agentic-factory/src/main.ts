import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { apiReference } from '@scalar/nestjs-api-reference';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { AppModule } from './app.module';
import { AGENT_WORK_ROOT, resolveCliAgentConfig } from './global/agent.config';
import { resolveFactorySettings } from './global/factory.config';
import { resolvePersistenceDriver } from './global/persistence.config';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const port = Number(process.env.PORT ?? 3010);
  const host = process.env.HOST?.trim() || '127.0.0.1';

  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const openApiFile = join(process.cwd(), 'docs', 'referencia', 'openapi.yaml');
  const openApiDocument = parse(readFileSync(openApiFile, 'utf8')) as Record<string, unknown>;
  app.use(
    '/docs',
    apiReference({
      content: openApiDocument,
      theme: 'purple',
    }),
  );

  const agents = resolveCliAgentConfig();
  const settings = resolveFactorySettings();
  logger.log(
    `PERSISTENCE=${resolvePersistenceDriver()} DEFAULT_AGENT=${agents.defaultKind} GITHUB=${settings.githubEnabled}`,
  );
  logger.log(`WORK_ROOT=${AGENT_WORK_ROOT}`);

  if (
    !process.env.API_KEY?.trim() &&
    host !== '127.0.0.1' &&
    host !== 'localhost'
  ) {
    logger.warn(
      `HOST=${host} sin API_KEY: cualquiera en la red puede lanzar agentes`,
    );
  }

  await app.listen(port, host);
  logger.log(
    `Agentic Factory escuchando en http://${host}:${port} (dashboard en /)`,
  );
}

void bootstrap();
