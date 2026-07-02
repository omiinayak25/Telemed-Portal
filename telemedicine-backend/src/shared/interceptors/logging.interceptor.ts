import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { getRequestId } from '../middleware/request-context.middleware';

interface AuthedRequest extends Request {
  user?: { id?: string; role?: string };
}

/**
 * Structured access logging: one line per request with method, path, status,
 * duration, requestId and (if authenticated) the user id/role. Errors are
 * logged with status too (the exception filter logs the stack separately).
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    const start = Date.now();
    const { method, originalUrl } = req;

    const logMeta = () => ({
      method,
      path: originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
      requestId: getRequestId(req),
      userId: req.user?.id,
      role: req.user?.role,
    });

    return next.handle().pipe(
      tap({
        next: () => this.logger.log(JSON.stringify(logMeta())),
        error: () => this.logger.warn(JSON.stringify(logMeta())),
      }),
    );
  }
}
