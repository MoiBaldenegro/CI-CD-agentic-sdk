import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const host = process.env.HOST?.trim() || '127.0.0.1';
  const port = Number(process.env.PORT ?? 3010);
  const logger = new Logger('Bootstrap');

  if (
    !process.env.API_KEY?.trim() &&
    host !== '127.0.0.1' &&
    host !== 'localhost'
  ) {
    logger.warn(
      `Escuchando en ${host} sin API_KEY: cualquiera en la red puede lanzar agentes.`,
    );
  }

  await app.listen(port, host);
  logger.log(`Agentic Factory escuchando en http://${host}:${port}`);
}

void bootstrap();
