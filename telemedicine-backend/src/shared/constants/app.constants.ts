/**
 * Centralized application constants.
 * Avoid magic strings/numbers scattered across the codebase (DRY).
 */

/** Header used to carry a request/correlation id across services and logs. */
export const REQUEST_ID_HEADER = 'x-request-id';
export const CORRELATION_ID_HEADER = 'x-correlation-id';

/** Property names attached to the Express request by RequestContextMiddleware. */
export const REQUEST_ID_KEY = 'requestId';
export const CORRELATION_ID_KEY = 'correlationId';

/** Pagination defaults. */
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Auth / token configuration keys and defaults. */
export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TOKEN_TTL_DAYS = 7;
export const BCRYPT_SALT_ROUNDS = 12;

/** Rate limiting (requests per window). */
export const RATE_LIMIT_TTL_MS = 60_000;
export const RATE_LIMIT_MAX = 120;
export const AUTH_RATE_LIMIT_MAX = 10;

/** Recognized week days for availability. */
export const WEEK_DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

/** Canonical zero-padded 24-hour time, e.g. "09:00". Shared by appointment
 * and availability DTOs so slot comparisons are always lexicographically safe. */
export const TIME_HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
