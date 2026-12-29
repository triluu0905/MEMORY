/** Every date on screen is written here. A day only, except the change history, which adds the time.
    For a stored day (YYYY-MM-DD) use todayLocal from lib/task-status, never toISOString: that is the
    UTC day, which is yesterday in Vietnam before 07:00. */
import { locale } from '../lib/i18n';

const DAY = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
type Time = string | number | Date | null | undefined;

function parse(value: Time): Date | null {
  if (value === null || value === undefined || value === '') return null;
  // A day without a time is local midnight, not UTC midnight.
  const text = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(text ? value + 'T00:00' : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const showDate = (value: Time): string =>
  parse(value)?.toLocaleDateString(locale(), DAY) ?? '';

/** For the change history only. */
export const showDateTime = (value: Time): string =>
  parse(value)?.toLocaleString(locale(), { ...DAY, hour: '2-digit', minute: '2-digit' }) ?? '';
