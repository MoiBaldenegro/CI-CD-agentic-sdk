import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  DomainValidationError,
  InvalidStateTransitionError,
  ResourceConflictError,
  ResourceNotFoundError,
} from 'lib/factory';

type DomainException =
  | DomainValidationError
  | InvalidStateTransitionError
  | ResourceConflictError
  | ResourceNotFoundError;

@Catch(
  DomainValidationError,
  InvalidStateTransitionError,
  ResourceConflictError,
  ResourceNotFoundError,
)
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(exception: DomainException, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();

    const status = resolveStatus(exception);
    const code = resolveCode(exception);

    this.logger.warn(
      `${request.method} ${request.path} -> ${status} ${code}: ${exception.message}`,
    );

    response.status(status).json({
      statusCode: status,
      code,
      message: exception.message,
      path: request.path,
      timestamp: new Date().toISOString(),
    });
  }
}

function resolveStatus(exception: DomainException): number {
  if (exception instanceof DomainValidationError) return HttpStatus.BAD_REQUEST;
  if (exception instanceof ResourceNotFoundError) return HttpStatus.NOT_FOUND;
  return HttpStatus.CONFLICT;
}

function resolveCode(exception: DomainException): string {
  if (exception instanceof InvalidStateTransitionError)
    return 'INVALID_STATE_TRANSITION';
  return exception.code;
}
