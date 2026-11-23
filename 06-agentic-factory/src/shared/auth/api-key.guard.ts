import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';

const IS_PUBLIC = 'isPublic';

/** Marca un endpoint como accesible sin API key (p. ej. el HTML del dashboard). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Si API_KEY está definida, exige el header x-api-key. EventSource (SSE) no
 * puede mandar headers, así que también se acepta ?key=.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.API_KEY?.trim();
    if (!expected) {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const query = request.query?.key;
    const provided =
      request.header('x-api-key') ?? (typeof query === 'string' ? query : '');
    if (!safeEqual(provided, expected)) {
      throw new UnauthorizedException('x-api-key inválida');
    }
    return true;
  }
}

export function safeEqual(a: string, b: string): boolean {
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(a), hash(b));
}
