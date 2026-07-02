/**
 * Marker shape returned by services for paginated collections.
 * The TransformInterceptor detects this shape and lifts `items` to the
 * envelope `data` field while moving pagination info into `meta.pagination`,
 * so list responses keep `data` as a plain array for clients.
 */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function paginated<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/** Type guard used by the TransformInterceptor. */
export function isPaginatedResult(
  value: unknown,
): value is PaginatedResult<unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    'items' in value &&
    'total' in value &&
    'page' in value &&
    'limit' in value &&
    Array.isArray((value as PaginatedResult<unknown>).items)
  );
}
