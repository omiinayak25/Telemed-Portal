import { isPaginatedResult, paginated } from './paginated-result';

describe('paginated()', () => {
  it('computes totalPages correctly', () => {
    const result = paginated([1, 2], 5, 1, 2);
    expect(result.items).toEqual([1, 2]);
    expect(result.total).toBe(5);
    expect(result.totalPages).toBe(3);
  });

  it('never returns 0 total pages', () => {
    expect(paginated([], 0, 1, 10).totalPages).toBe(1);
  });
});

describe('isPaginatedResult()', () => {
  it('recognizes a paginated shape', () => {
    expect(isPaginatedResult(paginated([], 0, 1, 10))).toBe(true);
  });

  it('rejects a plain object / array', () => {
    expect(isPaginatedResult({ data: [] })).toBe(false);
    expect(isPaginatedResult([])).toBe(false);
    expect(isPaginatedResult(null)).toBe(false);
  });
});
