/** Every date on screen is written here. A day only, except the change history, which adds the time.
    For a stored day (YYYY-MM-DD) use todayLocal from lib/task-status, never toISOString: that is the
    UTC day, which is yesterday in Vietnam before 07:00. */
import { dateFormat } from '../lib/date-format';
import { locale } from '../lib/i18n';

export { DATE_FORMATS, dateFormat, setDateFormat } from '../lib/date-format';

type Time = string | number | Date | null | undefined;

function parse(value: Time): Date | null {
  if (value === null || value === undefined || value === '') return null;
  // A day without a time is local midnight, not UTC midnight.
  const text = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(text ? value + 'T00:00' : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function day(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = String(date.getFullYear());
  const format = dateFormat();
  if (format === 'yyyy-mm-dd') return `${y}-${m}-${d}`;
  return format === 'mm/dd/yyyy' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

export const showDate = (value: Time): string => {
  const date = parse(value);
  return date ? day(date) : '';
};

/** For the change history only. */
export const showDateTime = (value: Time): string => {
  const date = parse(value);
  if (!date) return '';
  return `${day(date)} ${date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}`;
};
