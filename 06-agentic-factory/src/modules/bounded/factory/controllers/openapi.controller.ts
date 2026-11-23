import { Controller, Get, Header } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { Public } from '../../../../shared/auth/api-key.guard';

@Controller()
export class OpenApiController {
  private readonly openApiFile = join(
    process.cwd(),
    'docs',
    'referencia',
    'openapi.yaml',
  );

  @Public()
  @Get('openapi.yaml')
  @Header('Content-Type', 'application/yaml; charset=utf-8')
  yaml(): string {
    return readFileSync(this.openApiFile, 'utf8');
  }

  @Public()
  @Get('openapi.json')
  @Header('Content-Type', 'application/json; charset=utf-8')
  json(): Record<string, unknown> {
    return parse(readFileSync(this.openApiFile, 'utf8')) as Record<string, unknown>;
  }
}
