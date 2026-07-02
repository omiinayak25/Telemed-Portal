import { WEEK_DAYS, WeekDay } from '../../../shared/constants/app.constants';

/**
 * Pure domain rules for appointment availability. No NestJS / Prisma / HTTP —
 * just business logic, so it is trivially unit-testable in isolation.
 */

/** Maps a date to its weekday name (Monday-first, matching WEEK_DAYS). */
export function weekdayOf(date: Date | string): WeekDay {
  const d = typeof date === 'string' ? new Date(date) : date;
  // getUTCDay: 0=Sun..6=Sat -> shift so Monday=0 to index WEEK_DAYS.
  return WEEK_DAYS[(d.getUTCDay() + 6) % 7];
}

/**
 * True when `time` (canonical HH:MM) falls within the [start, end) window.
 * End-exclusive: a slot at exactly `end` is outside the window.
 */
export function isWithinWindow(
  time: string,
  start: string,
  end: string,
): boolean {
  return time >= start && time < end;
}
