import { getCalendarClient, getCalendarId, withCalendarRetry } from '@/lib/calendar';
import { parseNaturalDate, toCalendarDateTime, formatEventTime } from '@/lib/parse-date';
import { prisma } from '@/lib/prisma';
import { addMinutes, addDays, format, parseISO, startOfDay, endOfDay } from 'date-fns';

const calendarId = () => getCalendarId();

function maskCred(s: string | undefined): string {
  if (s == null || s === '') return '(empty)';
  if (s.length <= 10) return `${s.slice(0, 10)} (len=${s.length})`;
  return `${s.slice(0, 10)}...`;
}

function logCalendarOAuthCreds(context: string): void {
  console.error(`[calendar-tools] ${context} — OAuth2 credentials (masked):`, {
    GMAIL_CLIENT_ID: maskCred(process.env.GMAIL_CLIENT_ID),
    GMAIL_CLIENT_SECRET: maskCred(process.env.GMAIL_CLIENT_SECRET),
    GMAIL_REFRESH_TOKEN: maskCred(process.env.GMAIL_REFRESH_TOKEN),
    GOOGLE_CALENDAR_ID: process.env.GOOGLE_CALENDAR_ID ?? '(empty)',
  });
}

function logCalendarError(context: string, err: unknown): void {
  const e = err as { code?: number; message?: string; response?: { data?: unknown; status?: number }; stack?: string };
  console.error(`[calendar-tools] ${context} — Google API error:`, {
    message: err instanceof Error ? err.message : String(err),
    code: e?.code,
    responseStatus: e?.response?.status,
    responseData: e?.response?.data,
    stack: err instanceof Error ? err.stack : undefined,
  });
  logCalendarOAuthCreds(context);
}

async function logCalendarAction(action: string, details: { calendarId?: string; eventId?: string; details?: string }) {
  await prisma.calendarAuditLog.create({
    data: {
      action,
      calendarId: details.calendarId ?? calendarId(),
      eventId: details.eventId ?? undefined,
      details: details.details ?? undefined,
    },
  });
}

export interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  description?: string;
  attendees?: string[];
  htmlLink?: string;
}

function parseEvent(item: { id?: string | null; summary?: string | null; start?: { dateTime?: string | null; date?: string | null }; end?: { dateTime?: string | null; date?: string | null }; description?: string | null; attendees?: Array<{ email?: string | null }>; htmlLink?: string | null }): CalendarEvent {
  const start = item.start?.dateTime ?? item.start?.date ?? '';
  const end = item.end?.dateTime ?? item.end?.date ?? start;
  return {
    id: item.id ?? '',
    summary: item.summary ?? '(No title)',
    start,
    end,
    description: item.description ?? undefined,
    attendees: item.attendees?.map((a) => a.email ?? '').filter(Boolean),
    htmlLink: item.htmlLink ?? undefined,
  };
}

function toReadableEvent(e: CalendarEvent): string {
  const time = formatEventTime(e.start, e.end);
  const att = e.attendees?.length ? ` (${e.attendees.join(', ')})` : '';
  return `• ${e.summary} — ${time}${att}`;
}

/** 1. Fetch events from Google Calendar in a date range. Accepts ISO or natural language. */
export async function getEvents(
  startDate: string,
  endDate: string
): Promise<{ success: boolean; events?: CalendarEvent[]; readable?: string; error?: string }> {
  try {
    const cal = getCalendarClient();
    let timeMin: string;
    let timeMax: string;
    const startParsed = parseNaturalDate(startDate);
    const endParsed = parseNaturalDate(endDate);
    if (startParsed) {
      timeMin = startParsed.date.toISOString();
    } else {
      timeMin = parseISO(startDate).toISOString();
    }
    if (endParsed) {
      timeMax = endParsed.date.toISOString();
    } else {
      timeMax = parseISO(endDate).toISOString();
    }
    const res = await withCalendarRetry(() =>
      cal.events.list({
        calendarId: calendarId(),
        timeMin,
        timeMax,
        singleEvents: true,
        orderBy: 'startTime',
      })
    );
    const items = (res.data.items ?? []) as Array<{ id?: string | null; summary?: string | null; start?: { dateTime?: string | null; date?: string | null }; end?: { dateTime?: string | null; date?: string | null }; description?: string | null; attendees?: Array<{ email?: string | null }>; htmlLink?: string | null }>;
    const events = items.map(parseEvent);
    const readable = events.length ? events.map(toReadableEvent).join('\n') : 'No events in this range.';
    await logCalendarAction('GET_EVENTS', { details: `${events.length} events` });
    return { success: true, events, readable };
  } catch (err) {
    logCalendarError('getEvents', err);
    const message = err instanceof Error ? err.message : String(err);
    await logCalendarAction('GET_EVENTS', { details: `error: ${message}` });
    return { success: false, error: message };
  }
}

/** 2. Create an event. Date/time can be ISO or natural language (e.g. "next Tuesday at 3PM"). */
export async function createEvent(
  title: string,
  date: string,
  time: string,
  durationMinutes: number,
  description?: string,
  attendees?: string[]
): Promise<{ success: boolean; eventId?: string; link?: string; readable?: string; error?: string }> {
  try {
    const cal = getCalendarClient();
    const parsed = parseNaturalDate(`${date} at ${time}`) ?? parseNaturalDate(date);
    if (!parsed) return { success: false, error: 'Could not parse date/time.' };
    let startDate = parsed.date;
    const endDate = addMinutes(startDate, durationMinutes || 60);
    const resource = {
      summary: title,
      description: description ?? undefined,
      start: toCalendarDateTime(startDate),
      end: toCalendarDateTime(endDate),
      attendees: attendees?.map((email) => ({ email })),
    };
    const res = await withCalendarRetry(() =>
      cal.events.insert({
        calendarId: calendarId(),
        requestBody: resource,
      })
    );
    const eventId = res.data.id ?? undefined;
    const link = (res.data as { htmlLink?: string }).htmlLink;
    const readable = `Created "${title}" on ${format(startDate, 'MMM d, yyyy')} at ${format(startDate, 'h:mm a')} for ${durationMinutes} min.`;
    await logCalendarAction('CREATE', { eventId, details: readable });
    return { success: true, eventId, link, readable };
  } catch (err) {
    logCalendarError('createEvent', err);
    const message = err instanceof Error ? err.message : String(err);
    await logCalendarAction('CREATE', { details: `error: ${message}` });
    return { success: false, error: message };
  }
}

/** 3. Delete an event. */
export async function deleteEvent(eventId: string): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    const cal = getCalendarClient();
    await withCalendarRetry(() =>
      cal.events.delete({
        calendarId: calendarId(),
        eventId,
      })
    );
    const readable = `Event ${eventId} deleted.`;
    await logCalendarAction('DELETE', { eventId, details: readable });
    return { success: true, readable };
  } catch (err) {
    logCalendarError('deleteEvent', err);
    const message = err instanceof Error ? err.message : String(err);
    await logCalendarAction('DELETE', { eventId, details: `error: ${message}` });
    return { success: false, error: message };
  }
}

/** 4. Update an existing event (e.g. title, start, end, description). */
export async function updateEvent(
  eventId: string,
  updates: { title?: string; start?: string; end?: string; description?: string }
): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    const cal = getCalendarClient();
    const existing = await withCalendarRetry(() =>
      cal.events.get({ calendarId: calendarId(), eventId })
    );
    const body = existing.data;
    if (!body) return { success: false, error: 'Event not found.' };
    const patch: Record<string, unknown> = {};
    if (updates.title) patch.summary = updates.title;
    if (updates.description !== undefined) patch.description = updates.description;
    if (updates.start) patch.start = updates.start.includes('T') ? { dateTime: updates.start } : { date: updates.start };
    if (updates.end) patch.end = updates.end.includes('T') ? { dateTime: updates.end } : { date: updates.end };
    await withCalendarRetry(() =>
      cal.events.patch({
        calendarId: calendarId(),
        eventId,
        requestBody: patch,
      })
    );
    const readable = `Updated event: ${Object.keys(updates).join(', ')}.`;
    await logCalendarAction('UPDATE', { eventId, details: readable });
    return { success: true, readable };
  } catch (err) {
    logCalendarError('updateEvent', err);
    const message = err instanceof Error ? err.message : String(err);
    await logCalendarAction('UPDATE', { eventId, details: `error: ${message}` });
    return { success: false, error: message };
  }
}

/** 5. Check if a time slot is free. */
export async function checkAvailability(
  date: string,
  timeSlot: string
): Promise<{ success: boolean; free?: boolean; readable?: string; error?: string }> {
  try {
    const parsed = parseNaturalDate(`${date} at ${timeSlot}`) ?? parseNaturalDate(date);
    if (!parsed) return { success: false, error: 'Could not parse date/time.' };
    const slotStart = parsed.date;
    const slotEnd = addMinutes(slotStart, 60);
    const cal = getCalendarClient();
    const res = await withCalendarRetry(() =>
      cal.events.list({
        calendarId: calendarId(),
        timeMin: slotStart.toISOString(),
        timeMax: slotEnd.toISOString(),
        singleEvents: true,
      })
    );
    const items = res.data.items ?? [];
    const free = items.length === 0;
    const readable = free
      ? `${format(slotStart, 'MMM d')} at ${format(slotStart, 'h:mm a')} is free.`
      : `${format(slotStart, 'MMM d')} at ${format(slotStart, 'h:mm a')} has ${items.length} event(s).`;
    await logCalendarAction('CHECK_AVAILABILITY', { details: readable });
    return { success: true, free, readable };
  } catch (err) {
    logCalendarError('checkAvailability', err);
    const message = err instanceof Error ? err.message : String(err);
    await logCalendarAction('CHECK_AVAILABILITY', { details: `error: ${message}` });
    return { success: false, error: message };
  }
}

/** 6. Set a reminder on an event (minutes before). */
export async function setReminder(
  eventId: string,
  minutesBefore: number
): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    const cal = getCalendarClient();
    const existing = await withCalendarRetry(() =>
      cal.events.get({ calendarId: calendarId(), eventId })
    );
    const body = existing.data;
    if (!body) return { success: false, error: 'Event not found.' };
    await withCalendarRetry(() =>
      cal.events.patch({
        calendarId: calendarId(),
        eventId,
        requestBody: {
          ...body,
          reminders: {
            useDefault: false,
            overrides: [{ method: 'email', minutes: minutesBefore }, { method: 'popup', minutes: minutesBefore }],
          },
        },
      })
    );
    const readable = `Reminder set for ${minutesBefore} minutes before the event.`;
    await logCalendarAction('SET_REMINDER', { eventId, details: readable });
    return { success: true, readable };
  } catch (err) {
    logCalendarError('setReminder', err);
    const message = err instanceof Error ? err.message : String(err);
    await logCalendarAction('SET_REMINDER', { eventId, details: `error: ${message}` });
    return { success: false, error: message };
  }
}

/** 6b. Next single upcoming event (from now), even if not today. */
export async function getNextUpcomingEvent(): Promise<{
  success: boolean;
  event?: CalendarEvent | null;
  error?: string;
}> {
  try {
    const now = new Date();
    const windowEnd = addDays(now, 14);
    const result = await getEvents(now.toISOString(), windowEnd.toISOString());
    if (!result.success || !result.events?.length) {
      return { success: true, event: null };
    }
    return { success: true, event: result.events[0] };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, event: null, error: message };
  }
}

/** 7. Return today's full schedule in human-readable format. */
export async function getTodaySchedule(): Promise<{ success: boolean; readable?: string; events?: CalendarEvent[]; error?: string }> {
  const today = new Date();
  const start = startOfDay(today).toISOString();
  const end = endOfDay(today).toISOString();
  const result = await getEvents(start, end);
  if (!result.success) return result;
  const events = result.events ?? [];
  const readable = events.length
    ? `Today's schedule (${events.length} event(s)):\n` + events.map(toReadableEvent).join('\n')
    : "You have no events scheduled for today.";
  return { success: true, events, readable };
}

/** 8. Find the next available time slot of given duration (minutes). */
export async function findNextFreeSlot(durationMinutes: number): Promise<{ success: boolean; start?: string; readable?: string; error?: string }> {
  try {
    const cal = getCalendarClient();
    const now = new Date();
    const windowEnd = addMinutes(now, 7 * 24 * 60); // 7 days ahead
    const res = await withCalendarRetry(() =>
      cal.events.list({
        calendarId: calendarId(),
        timeMin: now.toISOString(),
        timeMax: windowEnd.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
      })
    );
    const items = (res.data.items ?? []) as Array<{ start?: { dateTime?: string | null }; end?: { dateTime?: string | null } }>;
    const busySlots = items
      .filter((e) => e.start?.dateTime && e.end?.dateTime)
      .map((e) => ({ start: new Date(e.start!.dateTime!), end: new Date(e.end!.dateTime!) }));
    let candidate = now;
    if (candidate.getMinutes() !== 0) candidate = addMinutes(candidate, 60 - candidate.getMinutes());
    candidate = addMinutes(candidate, -candidate.getMinutes() % 30);
    while (candidate < windowEnd) {
      const slotEnd = addMinutes(candidate, durationMinutes);
      const overlaps = busySlots.some(
        (b) => candidate < b.end && slotEnd > b.start
      );
      if (!overlaps) {
        const readable = `Next free slot: ${format(candidate, 'EEEE, MMM d')} at ${format(candidate, 'h:mm a')} (${durationMinutes} min).`;
        await logCalendarAction('FIND_FREE_SLOT', { details: readable });
        return { success: true, start: candidate.toISOString(), readable };
      }
      candidate = addMinutes(candidate, 30);
    }
    await logCalendarAction('FIND_FREE_SLOT', { details: 'no slot in 7 days' });
    return { success: false, readable: 'No free slot found in the next 7 days.', error: 'No slot found' };
  } catch (err) {
    logCalendarError('findNextFreeSlot', err);
    const message = err instanceof Error ? err.message : String(err);
    await logCalendarAction('FIND_FREE_SLOT', { details: `error: ${message}` });
    return { success: false, error: message };
  }
}
