import { NextResponse } from 'next/server';
import { getUnreadCount, readEmails } from '@/tools/email-tools';
import { getTodaySchedule, getNextUpcomingEvent } from '@/tools/calendar-tools';
import { getDailySummary, getTasks, getUpcomingTasks } from '@/tools/task-tools';
import { getNewsHeadlines } from '@/tools/research-tools';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export type TaskItem = { id: string; title: string; dueDate: string | null; priority: string };
export type CalendarEventItem = { summary: string; start: string; end: string };

export type EmailItem = { id: string; from: string; subject: string; snippet: string; date: string };

export type DashboardWidgets = {
  email: { unreadCount: number; lastSubjects: string[]; recentEmails: EmailItem[]; error?: string };
  calendar: {
    events: CalendarEventItem[];
    nextMeeting: CalendarEventItem | null;
    error?: string;
  };
  tasks: {
    pending: number;
    completed: number;
    total: number;
    completionPercent: number;
    todayTasks: TaskItem[];
    upcomingTasks: TaskItem[];
    error?: string;
  };
  news: { headlines: Array<{ title: string; url: string; source: string }>; error?: string };
  aiNews: { headlines: Array<{ title: string; url: string; source: string }>; error?: string };
  notes: { notes: Array<{ id: string; title: string; contentPreview: string }>; error?: string };
  documents: { documents: Array<{ id: string; filename: string; summary: string | null; category: string | null }>; error?: string };
};

export async function GET() {
  try {
    const [emailRes, scheduleRes, tasksRes, newsRes, aiNewsRes, notesList, docsList] = await Promise.all([
      getEmailWidget(),
      getCalendarWidget(),
      getTasksWidget(),
      getNewsWidget(),
      getAINewsWidget(),
      getNotesWidget(),
      getDocumentsWidget(),
    ]);

    return NextResponse.json(
      {
        email: emailRes,
        calendar: scheduleRes,
        tasks: tasksRes,
        news: newsRes,
        aiNews: aiNewsRes,
        notes: notesList,
        documents: docsList,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Dashboard API error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load dashboard' },
      { status: 500 }
    );
  }
}

async function getEmailWidget(): Promise<DashboardWidgets['email']> {
  try {
    const [countRes, emailsRes] = await Promise.all([
      getUnreadCount(),
      readEmails(3),
    ]);
    const unreadCount = countRes.success && countRes.count !== undefined ? countRes.count : 0;
    const emails = emailsRes.success && emailsRes.emails ? emailsRes.emails.slice(0, 3) : [];
    const lastSubjects = emails.map((e) => e.subject || '(No subject)');
    const recentEmails: EmailItem[] = emails.map((e) => ({
      id: e.id,
      from: e.from,
      subject: e.subject || '(No subject)',
      snippet: e.snippet,
      date: e.date,
    }));
    return { unreadCount, lastSubjects, recentEmails, error: countRes.error ?? emailsRes.error };
  } catch (err) {
    return {
      unreadCount: 0,
      lastSubjects: [],
      recentEmails: [],
      error: err instanceof Error ? err.message : 'Email unavailable',
    };
  }
}

async function getCalendarWidget(): Promise<DashboardWidgets['calendar']> {
  try {
    const [scheduleRes, nextRes] = await Promise.all([
      getTodaySchedule(),
      getNextUpcomingEvent(),
    ]);
    const events =
      scheduleRes.success && scheduleRes.events
        ? scheduleRes.events.slice(0, 5).map((e) => ({
            summary: e.summary,
            start: e.start,
            end: e.end,
          }))
        : [];
    const nextMeeting =
      nextRes.success && nextRes.event
        ? { summary: nextRes.event.summary, start: nextRes.event.start, end: nextRes.event.end }
        : null;
    return {
      events,
      nextMeeting,
      error: scheduleRes.error ?? nextRes.error,
    };
  } catch (err) {
    return {
      events: [],
      nextMeeting: null,
      error: err instanceof Error ? err.message : 'Calendar unavailable',
    };
  }
}

function toTaskItem(t: Record<string, unknown>): TaskItem {
  return {
    id: String(t.id ?? ''),
    title: String(t.title ?? ''),
    dueDate: t.dueDate != null ? String(t.dueDate) : null,
    priority: String(t.priority ?? 'medium'),
  };
}

async function getTasksWidget(): Promise<DashboardWidgets['tasks']> {
  try {
    const [summaryRes, todayRes, upcomingRes] = await Promise.all([
      getDailySummary(),
      getTasks('today'),
      getUpcomingTasks(7),
    ]);
    if (!summaryRes.success) {
      return {
        pending: 0,
        completed: 0,
        total: 0,
        completionPercent: 0,
        todayTasks: [],
        upcomingTasks: [],
        error: summaryRes.error,
      };
    }
    const todayTasks = (todayRes.success && todayRes.tasks ? todayRes.tasks : []).map(toTaskItem);
    const upcomingTasks = (upcomingRes.success && upcomingRes.tasks ? upcomingRes.tasks : []).map(toTaskItem);
    return {
      pending: summaryRes.pending ?? 0,
      completed: summaryRes.completed ?? 0,
      total: summaryRes.total ?? 0,
      completionPercent: summaryRes.completionPercent ?? 0,
      todayTasks,
      upcomingTasks,
      error: summaryRes.error ?? todayRes.error ?? upcomingRes.error,
    };
  } catch (err) {
    return {
      pending: 0,
      completed: 0,
      total: 0,
      completionPercent: 0,
      todayTasks: [],
      upcomingTasks: [],
      error: err instanceof Error ? err.message : 'Tasks unavailable',
    };
  }
}

async function getNewsWidget(): Promise<DashboardWidgets['news']> {
  try {
    const res = await getNewsHeadlines('general');
    if (!res.success || !res.articles) {
      return { headlines: [], error: res.error };
    }
    const headlines = res.articles.slice(0, 3).map((a) => ({
      title: a.title,
      url: a.url,
      source: a.source,
    }));
    return { headlines, error: res.error };
  } catch (err) {
    return {
      headlines: [],
      error: err instanceof Error ? err.message : 'News unavailable',
    };
  }
}

async function getAINewsWidget(): Promise<DashboardWidgets['aiNews']> {
  try {
    const res = await getNewsHeadlines('artificial intelligence', 3);
    if (!res.success || !res.articles) {
      return { headlines: [], error: res.error };
    }
    const headlines = res.articles.slice(0, 3).map((a) => ({
      title: a.title,
      url: a.url,
      source: a.source,
    }));
    return { headlines, error: res.error };
  } catch (err) {
    return {
      headlines: [],
      error: err instanceof Error ? err.message : 'AI news unavailable',
    };
  }
}

async function getNotesWidget(): Promise<DashboardWidgets['notes']> {
  try {
    const list = await prisma.conversationHistory.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    const notes = list.map((n) => ({
      id: n.id,
      title: 'Summary',
      contentPreview: n.summary.slice(0, 80) + (n.summary.length > 80 ? '…' : ''),
    }));
    return { notes };
  } catch (err) {
    return {
      notes: [],
      error: err instanceof Error ? err.message : 'Notes unavailable',
    };
  }
}

async function getDocumentsWidget(): Promise<DashboardWidgets['documents']> {
  try {
    const list = await prisma.document.findMany({
      select: { id: true, filename: true, summary: true, category: true },
      orderBy: { uploadedAt: 'desc' },
      take: 3,
    });
    const documents = list.map((d) => ({
      id: d.id,
      filename: d.filename,
      summary: d.summary,
      category: d.category,
    }));
    return { documents };
  } catch (err) {
    return {
      documents: [],
      error: err instanceof Error ? err.message : 'Documents unavailable',
    };
  }
}
