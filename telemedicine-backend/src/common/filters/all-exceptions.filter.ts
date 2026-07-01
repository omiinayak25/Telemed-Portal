import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ErrorCode } from '../errors/error-codes';
import { getRequestId } from '../middleware/request-context.middleware';

interface ErrorEnvelope {
  success: false;
  statusCode: number;
  errorCode: string;
  message: string;
  errors?: unknown;
  timestamp: string;
  path: string;
  requestId?: string;
}

/**
 * Global exception filter. Converts every thrown error into a consistent
 * error envelope and logs it (with stack for 5xx). Never leaks internal
 * details or stack traces to clients.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const status = this.resolveStatus(exception);
    const { errorCode, message, errors } = this.resolveBody(exception, status);

    const envelope: ErrorEnvelope = {
      success: false,
      statusCode: status,
      errorCode,
      message,
      errors,
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
      requestId: getRequestId(req),
    };

    const logLine = JSON.stringify({
      statusCode: status,
      errorCode,
      message,
      method: req.method,
      path: req.originalUrl,
      requestId: getRequestId(req),
    });

    if (status >= 500) {
      this.logger.error(
        logLine,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(logLine);
    }

    res.status(status).json(envelope);
  }

  private resolveStatus(exception: unknown): number {
    if (exception instanceof HttpException) return exception.getStatus();
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private resolveBody(
    exception: unknown,
    status: number,
  ): { errorCode: string; message: string; errors?: unknown } {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'string') {
        return { errorCode: this.defaultCode(status), message: response };
      }
      const r = response as Record<string, unknown>;
      // class-validator errors arrive as { message: string[], error, statusCode }
      const rawMessage = r.message;
      const message = Array.isArray(rawMessage)
        ? 'Validation failed'
        : ((rawMessage as string) ?? exception.message);
      const errorCode =
        (r.errorCode as string) ??
        (Array.isArray(rawMessage)
          ? ErrorCode.VALIDATION_ERROR
          : this.defaultCode(status));
      return {
        errorCode,
        message,
        errors: Array.isArray(rawMessage) ? rawMessage : undefined,
      };
    }
    // Unknown / unexpected error — do not leak details.
    return {
      errorCode: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected error occurred',
    };
  }

  private defaultCode(status: number): string {
    switch (status) {
      case 400:
        return ErrorCode.BAD_REQUEST;
      case 401:
        return ErrorCode.UNAUTHENTICATED;
      case 403:
        return ErrorCode.FORBIDDEN;
      case 404:
        return ErrorCode.NOT_FOUND;
      case 409:
        return ErrorCode.CONFLICT;
      case 429:
        return ErrorCode.RATE_LIMITED;
      default:
        return ErrorCode.INTERNAL_ERROR;
    }
  }
}
