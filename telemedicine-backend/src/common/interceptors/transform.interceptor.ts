import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { isPaginatedResult } from '../dto/paginated-result';
import { getRequestId } from '../middleware/request-context.middleware';

export interface ApiEnvelope<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
  timestamp: string;
  path: string;
  requestId?: string;
}

/**
 * Wraps every successful JSON response in a consistent envelope:
 *   { success, data, meta?, timestamp, path, requestId }
 *
 * For paginated results the collection is placed on `data` and pagination
 * metadata on `meta.pagination`, so clients always receive an array on `data`.
 *
 * Routes that stream via `@Res()` (e.g. PDF download) bypass this because Nest
 * does not serialize their return value.
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiEnvelope<unknown>
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiEnvelope<unknown>> {
    const req = context.switchToHttp().getRequest<Request>();
    const base = {
      success: true as const,
      timestamp: new Date().toISOString(),
      path: req.originalUrl,
      requestId: getRequestId(req),
    };

    return next.handle().pipe(
      map((payload) => {
        if (isPaginatedResult(payload)) {
          const { items, ...pagination } = payload;
          return { ...base, data: items, meta: { pagination } };
        }
        return { ...base, data: payload ?? null };
      }),
    );
  }
}
