import { isWithinWindow, weekdayOf } from './availability.policy';

describe('availability policy', () => {
  describe('weekdayOf', () => {
    it('maps dates to Monday-first weekday names', () => {
      expect(weekdayOf('2024-01-01')).toBe('MONDAY'); // known Monday
      expect(weekdayOf('2024-01-06')).toBe('SATURDAY');
      expect(weekdayOf('2024-01-07')).toBe('SUNDAY');
    });
  });

  describe('isWithinWindow', () => {
    it('accepts a time inside the window (start inclusive)', () => {
      expect(isWithinWindow('09:00', '09:00', '17:00')).toBe(true);
      expect(isWithinWindow('10:30', '09:00', '17:00')).toBe(true);
    });

    it('rejects the end boundary (end exclusive) and out-of-window times', () => {
      expect(isWithinWindow('17:00', '09:00', '17:00')).toBe(false);
      expect(isWithinWindow('08:59', '09:00', '17:00')).toBe(false);
      expect(isWithinWindow('17:30', '09:00', '17:00')).toBe(false);
    });
  });
});
