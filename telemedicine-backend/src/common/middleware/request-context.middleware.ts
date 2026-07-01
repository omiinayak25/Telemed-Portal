import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import {
  CORRELATION_ID_HEADER,
  CORRELATION_ID_KEY,
  REQUEST_ID_HEADER,
  REQUEST_ID_KEY,
} from '../constants/app.constants';

/**
 * Assigns a request id (and honours an inbound correlation id) so every log
 * line and response can be traced end-to-end. Echoes both ids back as response
 * headers.
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const incomingRequestId =
      (req.headers[REQUEST_ID_HEADER] as string) || randomUUID();
    const correlationId =
      (req.headers[CORRELATION_ID_HEADER] as string) || incomingRequestId;

    (req as Request & Record<string, string>)[REQUEST_ID_KEY] =
      incomingRequestId;
    (req as Request & Record<string, string>)[CORRELATION_ID_KEY] =
      correlationId;

    res.setHeader(REQUEST_ID_HEADER, incomingRequestId);
    res.setHeader(CORRELATION_ID_HEADER, correlationId);
    next();
  }
}

/** Helper to read the request id off an Express request. */
export function getRequestId(req: unknown): string | undefined {
  return (req as Record<string, string> | undefined)?.[REQUEST_ID_KEY];
}
