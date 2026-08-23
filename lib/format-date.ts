/**
 * Display timezone for all UI dates (Richmond Hill / EST–EDT).
 * Use with Intl.DateTimeFormat so dates show in local time instead of UTC.
 */
export const DISPLAY_TIMEZONE = 'America/Toronto';

const defaultOptions: Intl.DateTimeFormatOptions = { timeZone: DISPLAY_TIMEZONE };

/**
 * Format a date in America/Toronto using Intl.DateTimeFormat.
 */
export function formatInToronto(
  date: Date | string,
  options: Intl.DateTimeFormatOptions = {}
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-CA', { ...defaultOptions, ...options }).format(d);
}

/** Current hour in Toronto (0–23) for greeting logic. */
export function getHoursInToronto(): number {
  return parseInt(
    new Intl.DateTimeFormat('en-CA', {
      ...defaultOptions,
      hour: 'numeric',
      hour12: false,
    }).format(new Date()),
    10
  );
}

/** Time only, e.g. "2:30 PM" in Toronto. */
export function formatTimeToronto(date: Date | string = new Date()): string {
  return formatInToronto(date, { hour: 'numeric', minute: '2-digit' });
}

/** Current date in America/Toronto as ISO-8601 date string (YYYY-MM-DD). */
export function getCurrentDateTorontoISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    ...defaultOptions,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  const y = get('year');
  const m = get('month').padStart(2, '0');
  const d = get('day').padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Short date, e.g. "Mon, Mar 10" or "Mar 10" in Toronto. */
export function formatDateShort(
  date: Date | string,
  opts: { weekday?: boolean } = {}
): string {
  const options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    ...(opts.weekday && { weekday: 'short' }),
  };
  return formatInToronto(date, options);
}

/** Date and time for chat logs / creation times, e.g. "Mar 6, 2025 at 2:30 PM" in Toronto. */
export function formatDateTimeToronto(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const dateStr = formatInToronto(d, { month: 'short', day: 'numeric', year: 'numeric' });
  const timeStr = formatInToronto(d, { hour: 'numeric', minute: '2-digit' });
  return `${dateStr} at ${timeStr}`;
}

/** Weekday only, e.g. "Mon" in Toronto. */
export function formatWeekdayToronto(date: Date | string): string {
  return formatInToronto(date, { weekday: 'short' });
}

/**
 * Return the calendar date (year, month, day) in America/Toronto for a given moment.
 * Month is 0-indexed for Date.
 */
function getDatePartsInToronto(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    ...defaultOptions,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month') - 1, day: get('day') };
}

/**
 * Human-readable relative due date in Toronto: "Today", "Tomorrow", weekday, or "Mon 10".
 */
export function formatTaskDueToronto(dueDate: string | null): string {
  if (!dueDate) return 'No date';
  const d = new Date(dueDate);
  const now = new Date();
  const today = getDatePartsInToronto(now);
  const tomorrow = (() => {
    const t = new Date(now);
    t.setDate(t.getDate() + 1);
    return getDatePartsInToronto(t);
  })();
  const due = getDatePartsInToronto(d);
  if (due.year === today.year && due.month === today.month && due.day === today.day) return 'Today';
  if (due.year === tomorrow.year && due.month === tomorrow.month && due.day === tomorrow.day) return 'Tomorrow';
  const next7Keys = new Set<string>();
  for (let i = 2; i <= 7; i++) {
    const t = new Date(now);
    t.setDate(t.getDate() + i);
    const p = getDatePartsInToronto(t);
    next7Keys.add(`${p.year}-${p.month}-${p.day}`);
  }
  if (next7Keys.has(`${due.year}-${due.month}-${due.day}`)) return formatWeekdayToronto(d);
  return formatDateShort(d);
}
