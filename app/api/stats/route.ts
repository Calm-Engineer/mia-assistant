import { NextResponse } from 'next/server';
import { getUnreadCount } from '@/tools/email-tools';
import { getTodaySchedule } from '@/tools/calendar-tools';
import { getDailySummary } from '@/tools/task-tools';
import { formatInToronto } from '@/lib/format-date';
import { parseISO, isBefore } from 'date-fns';

export const dynamic = 'force-dynamic';

export type StatsResponse = {
  emailCount?: number;
  todaysTasks?: number;
  nextMeeting?: string;
};

/** GET /api/stats — email count, today's task count, next meeting. For MiaChat sidebar. */
export async function GET() {
  try {
    const [emailRes, scheduleRes, tasksRes] = await Promise.all([
      getUnreadCount(),
      getTodaySchedule(),
      getDailySummary(),
    ]);

    const emailCount =
      emailRes.success && typeof emailRes.count === 'number' ? emailRes.count : undefined;

    const todaysTasks =
      tasksRes.success && typeof tasksRes.total === 'number' ? tasksRes.total : undefined;

    let nextMeeting: string | undefined;
    if (scheduleRes.success && scheduleRes.events?.length) {
      const now = new Date();
      const upcoming = scheduleRes.events.find((e) => {
        try {
          return !isBefore(parseISO(e.start), now);
        } catch {
          return true;
        }
      });
      const event = upcoming ?? scheduleRes.events[0];
      try {
        const startDate = parseISO(event.start);
        nextMeeting = `${event.summary} at ${formatInToronto(startDate, { hour: 'numeric', minute: '2-digit' })}`;
      } catch {
        nextMeeting = event.summary;
      }
    }

    return NextResponse.json({
      emailCount,
      todaysTasks,
      nextMeeting,
    } satisfies StatsResponse);
  } catch (err) {
    console.error('Stats API error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load stats' },
      { status: 500 }
    );
  }
}
