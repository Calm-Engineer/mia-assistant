import {
  addDays,
  setHours,
  setMinutes,
  startOfDay,
  getDay,
  parseISO,
  isValid,
  format,
} from 'date-fns';

const DAY_NAMES: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/**
 * Parse natural language date/time like "next Tuesday at 3PM" or ISO string.
 * Uses date-fns for all date math. Returns ISO string for calendar API.
 */
export function parseNaturalDate(input: string, baseDate: Date = new Date()): { date: Date; time?: { hours: number; minutes: number } } | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  // ISO format
  const iso = parseISO(trimmed);
  if (isValid(iso)) return { date: iso };

  // "today" / "tomorrow"
  let date = startOfDay(baseDate);
  if (trimmed === 'today') return { date };
  if (trimmed === 'tomorrow') return { date: addDays(date, 1) };

  // "next Tuesday" / "next monday" etc.
  const nextMatch = trimmed.match(/next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/);
  if (nextMatch) {
    const dayName = nextMatch[1];
    const targetDay = DAY_NAMES[dayName] ?? 0;
    const d = startOfDay(baseDate);
    const currentDay = getDay(d);
    let daysToAdd = targetDay - currentDay;
    if (daysToAdd <= 0) daysToAdd += 7;
    date = addDays(d, daysToAdd);
  }

  // "at 3PM" / "at 3:30 PM" / "at 9am"
  const timeMatch = trimmed.match(/at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  const timeMatchAlt = trimmed.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
  const timePart = timeMatch ?? timeMatchAlt;
  let hours = 0;
  let minutes = 0;
  if (timePart) {
    hours = parseInt(timePart[1], 10);
    minutes = timePart[2] ? parseInt(timePart[2], 10) : 0;
    const period = (timePart[3] ?? '').toLowerCase();
    if (period === 'pm' && hours < 12) hours += 12;
    if (period === 'am' && hours === 12) hours = 0;
  }

  if (timePart) {
    date = setHours(setMinutes(date, minutes), hours);
    return { date, time: { hours, minutes } };
  }
  return { date };
}

/** Convert to ISO string for Google Calendar API (date or datetime). */
export function toCalendarDateTime(date: Date, allDay?: boolean): { dateTime?: string; date?: string } {
  if (allDay) {
    return { date: format(date, 'yyyy-MM-dd') };
  }
  return { dateTime: date.toISOString() };
}

export function formatEventTime(start: string, end?: string): string {
  try {
    const s = start.includes('T') ? parseISO(start) : startOfDay(parseISO(start));
    const e = end && end.includes('T') ? parseISO(end) : end ? startOfDay(parseISO(end)) : null;
    const timeStr = start.includes('T') ? format(s, 'h:mm a') : 'all day';
    if (e && start.includes('T') && end?.includes('T')) {
      return `${format(s, 'MMM d, h:mm a')} – ${format(e, 'h:mm a')}`;
    }
    if (start.includes('T')) return `${format(s, 'MMM d')} at ${timeStr}`;
    return format(s, 'EEEE, MMM d');
  } catch {
    return start;
  }
}
