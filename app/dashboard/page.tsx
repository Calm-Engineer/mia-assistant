'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import type { DashboardWidgets, TaskItem, EmailItem, CalendarEventItem } from '@/app/api/dashboard/route';
import {
  getHoursInToronto,
  formatTimeToronto,
  formatInToronto,
  getCurrentDateTorontoISO,
} from '@/lib/format-date';
import {
  Mail,
  CalendarDays,
  ListTodo,
  Sparkles,
  MessageCircle,
  Brain,
  FileText,
  RefreshCw,
  Newspaper,
  Globe,
  Send,
  Check,
  Search,
  PenLine,
  Bell,
  Clock,
  Bookmark,
  Upload,
  ScanLine,
} from 'lucide-react';

const REFRESH_MS = 15_000;

// Agent codes powering each module — used for the "N agents online" count and card labels.
const AGENTS = ['ARIA', 'CAL', 'NOVA', 'REX', 'MEMO', 'SAGE'] as const;

/* ── Per-module accent colors (icon square + card left border) ────────── */
const MODULE_STYLE = {
  email:    { border: '#2f5bd8', iconBg: '#dbe4ff', iconColor: '#1e46c4' },
  calendar: { border: '#12805c', iconBg: '#cdeddf', iconColor: '#0b6e4f' },
  chat:     { border: '#5a6478', iconBg: '#e1e5ec', iconColor: '#3b475a' },
  research: { border: '#5b3fd6', iconBg: '#e0dafd', iconColor: '#4b2ecc' },
  news:     { border: '#c2620f', iconBg: '#fbe0cb', iconColor: '#9c4b0c' },
  tasks:    { border: '#a32c7d', iconBg: '#f8d9ec', iconColor: '#91206e' },
  memory:   { border: '#6941c6', iconBg: '#e6dcfc', iconColor: '#5a33bb' },
  docs:     { border: '#a06a08', iconBg: '#fbe8c2', iconColor: '#8a5a06' },
} as const;

const BTN_PRIMARY =
  'inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-lg bg-[#2f5bd8] text-white text-[12.5px] font-medium hover:bg-[#254bbb] transition-colors whitespace-nowrap';
const BTN_SECONDARY =
  'inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-lg border border-[#d7dae0] bg-white text-[#344054] text-[12.5px] font-medium hover:bg-[#f6f7f9] transition-colors whitespace-nowrap';

// ── Helpers ─────────────────────────────────────────────────────────────
function getGreeting() {
  const h = getHoursInToronto();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
function getTorontoDateDisplay() {
  const iso = getCurrentDateTorontoISO();
  const [y, m, d] = iso.split('-').map(Number);
  return formatInToronto(new Date(y!, m! - 1, d!), { month: 'short', day: 'numeric', year: 'numeric' });
}
function formatEmailTime(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return formatInToronto(d, { hour: 'numeric', minute: '2-digit' });
}

// ── Card shell ──────────────────────────────────────────────────────────
function CardShell({
  accent,
  letter,
  title,
  agentCode,
  badge,
  children,
  footer,
  span2,
}: {
  accent: { border: string; iconBg: string; iconColor: string };
  letter: string;
  title: string;
  agentCode: string;
  badge?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  span2?: boolean;
}) {
  return (
    <article
      className={`flex flex-col bg-white border border-[#e6e8eb] rounded-2xl shadow-sm overflow-hidden ${span2 ? 'md:col-span-2' : ''}`}
      style={{ borderLeft: `3px solid ${accent.border}`, boxShadow: '0 1px 2px rgba(16,24,40,0.04)' }}
    >
      <header className="flex items-center gap-3 px-5 pt-[18px]">
        <div
          className="w-[30px] h-[30px] rounded-lg grid place-items-center text-[13px] font-semibold flex-shrink-0"
          style={{ background: accent.iconBg, color: accent.iconColor }}
        >
          {letter}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[14.5px] font-semibold text-gray-900 truncate">{title}</div>
          <div className="text-[11.5px] text-gray-400 tracking-wider mt-0.5">{agentCode}</div>
        </div>
        {badge}
      </header>
      <div className="px-5 pt-4 flex-1">{children}</div>
      {footer && (
        <div className="flex flex-wrap gap-2 mt-auto px-5 py-[18px] border-t border-[#f0f1f3]">{footer}</div>
      )}
    </article>
  );
}

function LiveBadge({ label = 'Live' }: { label?: string }) {
  return (
    <span className="flex items-center gap-1.5 text-[11.5px] text-gray-500 flex-shrink-0 whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
      {label}
    </span>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [data, setData] = useState<DashboardWidgets | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [time, setTime] = useState(() => formatTimeToronto());
  const [dateDisplay, setDateDisplay] = useState(getTorontoDateDisplay);
  const [userName, setUserName] = useState('Rodney');
  const [liveUnreadCount, setLiveUnreadCount] = useState<number | null>(null);

  useEffect(() => {
    fetch('/api/preference?key=name')
      .then((r) => (r.ok ? r.json() : { value: null }))
      .then((j: { value?: string | null }) => {
        const n = j?.value?.trim();
        if (n) setUserName(n);
      })
      .catch(() => {});
  }, []);

  const fetchDashboard = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setRefreshing(true);
    try {
      const res = await fetch('/api/dashboard');
      setData(res.ok ? await res.json() : null);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
      if (showRefreshing) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    const id = setInterval(fetchDashboard, REFRESH_MS);
    return () => clearInterval(id);
  }, [fetchDashboard]);

  useEffect(() => {
    const id = setInterval(() => {
      setTime(formatTimeToronto());
      setDateDisplay(getTorontoDateDisplay());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const poll = () =>
      fetch('/api/stats')
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { emailCount?: number } | null) => {
          if (typeof j?.emailCount === 'number') setLiveUnreadCount(j.emailCount);
        })
        .catch(() => {});
    poll();
    const id = setInterval(poll, 60_000);
    return () => clearInterval(id);
  }, []);

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#f6f7f9' }}>
        <div className="flex items-center gap-3 text-blue-700 animate-pulse">
          <Sparkles className="w-6 h-6" />
          <span className="font-semibold text-lg">Loading MIA Dashboard…</span>
        </div>
      </div>
    );
  }

  const email = data?.email,
    calendar = data?.calendar,
    tasks = data?.tasks,
    news = data?.news,
    aiNews = data?.aiNews,
    notes = data?.notes,
    documents = data?.documents;

  const unreadCount = liveUnreadCount ?? email?.unreadCount ?? 0;
  const meetingsToday = calendar?.events?.length ?? 0;
  const tasksPending = tasks?.pending ?? 0;
  const aiUpdates = aiNews?.headlines?.length ?? 0;
  const topNewsHeadline = news?.headlines?.[0];
  const dedupedNotes = (notes?.notes ?? []).filter(
    (n, i, arr) => arr.findIndex((x) => x.title === n.title) === i
  );

  return (
    <div className="min-h-screen font-sans antialiased text-[#101828]" style={{ background: '#f6f7f9' }}>
      {/* ── Sticky header ─────────────────────────────────────────────── */}
      <header className="sticky top-0 z-10 flex items-center justify-between gap-6 px-10 py-5 bg-white border-b border-[#e6e8eb]">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tight">
            {getGreeting()}, {userName}
          </h1>
          <p className="text-[13px] text-[#667085] mt-[3px]">
            {dateDisplay} · {time} · Toronto, Canada
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => fetchDashboard(true)} disabled={refreshing} className={BTN_SECONDARY}>
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link href="/chat" className={BTN_PRIMARY}>
            <MessageCircle className="w-3.5 h-3.5" />
            Open Chat
          </Link>
        </div>
      </header>

      <main className="max-w-[1360px] mx-auto px-10 pt-7 pb-14">
        {/* ── Summary bar ─────────────────────────────────────────────── */}
        <section
          className="flex items-center gap-8 px-[26px] py-[22px] bg-white border border-[#e6e8eb] rounded-2xl"
          style={{ boxShadow: '0 1px 2px rgba(16,24,40,0.04)' }}
        >
          <div className="flex items-center gap-3.5 min-w-[230px]">
            <div className="w-11 h-11 rounded-xl bg-[#2f5bd8] text-white grid place-items-center text-[15px] font-semibold tracking-wide">
              MIA
            </div>
            <div>
              <div className="text-[15px] font-semibold">MIA</div>
              <div className="text-[12.5px] text-[#667085] mt-0.5">
                Personal assistant · {AGENTS.length} agents online
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-7 flex-1">
            <div>
              <div className="text-[22px] font-semibold tracking-tight">{unreadCount}</div>
              <div className="text-[12px] text-[#667085] mt-0.5">Unread email</div>
            </div>
            <div>
              <div className="text-[22px] font-semibold tracking-tight">{meetingsToday}</div>
              <div className="text-[12px] text-[#667085] mt-0.5">Meetings today</div>
            </div>
            <div>
              <div className="text-[22px] font-semibold tracking-tight">{tasksPending}</div>
              <div className="text-[12px] text-[#667085] mt-0.5">Tasks pending</div>
            </div>
            <div>
              <div className="text-[22px] font-semibold tracking-tight">{aiUpdates}</div>
              <div className="text-[12px] text-[#667085] mt-0.5">AI updates</div>
            </div>
          </div>
          <Link href="/chat" className={BTN_SECONDARY}>
            Ask MIA
          </Link>
        </section>

        {/* ── Card grid ────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5">
          {/* 1. Email Manager */}
          <CardShell
            accent={MODULE_STYLE.email}
            letter="A"
            title="Email Manager"
            agentCode="ARIA"
            badge={!email?.error ? <LiveBadge /> : undefined}
            footer={
              <>
                <Link href={`/chat?q=${encodeURIComponent('Draft a reply to my latest email')}`} className={BTN_PRIMARY}>
                  <PenLine className="w-3.5 h-3.5" />
                  Draft reply
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('Compose a new email')}`} className={BTN_SECONDARY}>
                  <Mail className="w-3.5 h-3.5" />
                  Compose
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('Send the draft I prepared')}`} className={BTN_SECONDARY}>
                  <Send className="w-3.5 h-3.5" />
                  Send
                </Link>
              </>
            }
          >
            {email?.error ? (
              <p className="text-amber-600 text-[12px]">{email.error}</p>
            ) : (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-[28px] font-semibold tracking-tight">{unreadCount}</span>
                  <span className="text-[12.5px] text-[#667085]">unread</span>
                </div>
                <div className="flex flex-col gap-3 mt-4">
                  {(email?.recentEmails ?? []).slice(0, 3).map((e: EmailItem) => (
                    <Link
                      key={e.id}
                      href={`/chat?q=${encodeURIComponent(`Summarize and reply to email from ${e.from} with subject: ${e.subject}`)}`}
                      className="block -mx-2 px-2 py-1 rounded-lg hover:bg-blue-50/80"
                    >
                      <div className="text-[13px] font-medium truncate">{e.subject}</div>
                      <div className="text-[12px] text-[#98a2b3] mt-0.5 truncate">
                        {e.from.replace(/<.*?>/, '').trim()}
                        {formatEmailTime(e.date) && ` · ${formatEmailTime(e.date)}`}
                      </div>
                    </Link>
                  ))}
                  {!email?.recentEmails?.length && <p className="text-[12px] text-[#98a2b3] italic">No recent emails</p>}
                </div>
              </>
            )}
          </CardShell>

          {/* 2. Smart Calendar */}
          <CardShell
            accent={MODULE_STYLE.calendar}
            letter="C"
            title="Smart Calendar"
            agentCode="CAL"
            badge={!calendar?.error ? <LiveBadge /> : undefined}
            footer={
              <>
                <Link href={`/chat?q=${encodeURIComponent('Schedule a meeting for me')}`} className={BTN_PRIMARY}>
                  <CalendarDays className="w-3.5 h-3.5" />
                  Schedule
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('Set a reminder for my next meeting')}`} className={BTN_SECONDARY}>
                  <Bell className="w-3.5 h-3.5" />
                  Remind me
                </Link>
              </>
            }
          >
            {calendar?.error ? (
              <p className="text-amber-600 text-[12px]">{calendar.error}</p>
            ) : !calendar?.events?.length ? (
              <div className="py-[22px] px-[18px] border border-dashed border-[#dcdfe4] rounded-[10px] text-center">
                <div className="text-[13px] font-medium text-[#344054]">No meetings scheduled</div>
                <div className="text-[12px] text-[#98a2b3] mt-1">Your day is clear</div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {calendar.events.slice(0, 3).map((e: CalendarEventItem, i: number) => (
                  <Link
                    key={i}
                    href={`/chat?q=${encodeURIComponent(`Tell me about my meeting: ${e.summary}`)}`}
                    className="block -mx-2 px-2 py-1 rounded-lg hover:bg-green-50/80"
                  >
                    <div className="text-[13px] font-medium truncate">{e.summary}</div>
                    <div className="text-[12px] text-[#98a2b3] mt-0.5">
                      {formatInToronto(new Date(e.start), { hour: 'numeric', minute: '2-digit' })} –{' '}
                      {formatInToronto(new Date(e.end), { hour: 'numeric', minute: '2-digit' })}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardShell>

          {/* 3. Unified Chat */}
          <CardShell
            accent={MODULE_STYLE.chat}
            letter="M"
            title="Unified Chat"
            agentCode="MIA CORE"
            footer={
              <Link href="/chat" className={BTN_PRIMARY}>
                <MessageCircle className="w-3.5 h-3.5" />
                Open chat
              </Link>
            }
          >
            <p className="text-[13px] text-[#475467] leading-relaxed">
              One conversation across every agent. Ask for anything, drop in files, and MIA routes the work.
            </p>
            <div className="flex flex-wrap gap-1.5 mt-4">
              {(
                [
                  { label: 'Email', q: 'Check my unread emails' },
                  { label: 'Calendar', q: 'What is on my calendar today?' },
                  { label: 'Tasks', q: 'List my pending tasks' },
                  { label: 'Research', q: 'Search the web for the latest AI news' },
                  { label: 'Memory', q: 'What do you remember about me?' },
                  { label: 'Docs', q: 'Summarize my documents' },
                ] as const
              ).map(({ label, q }) => (
                <Link
                  key={label}
                  href={`/chat?q=${encodeURIComponent(q)}`}
                  className="px-2.5 py-1 rounded-full bg-[#f4f5f7] text-[#475467] text-[12px] hover:bg-[#e9eaee] transition-colors"
                >
                  {label}
                </Link>
              ))}
            </div>
          </CardShell>

          {/* 4. AI Research */}
          <CardShell
            accent={MODULE_STYLE.research}
            letter="N"
            title="AI Research"
            agentCode="NOVA"
            badge={!aiNews?.error ? <LiveBadge label={`${aiUpdates} today`} /> : undefined}
            footer={
              <>
                <Link href={`/chat?q=${encodeURIComponent('Search the web for the latest AI news')}`} className={BTN_PRIMARY}>
                  <Search className="w-3.5 h-3.5" />
                  Search web
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('Generate a research report')}`} className={BTN_SECONDARY}>
                  <FileText className="w-3.5 h-3.5" />
                  Generate report
                </Link>
              </>
            }
          >
            <div className="flex flex-col gap-3">
              {(aiNews?.headlines ?? []).slice(0, 3).map((h, i) => (
                <a
                  key={i}
                  href={h.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block -mx-2 px-2 py-1 rounded-lg hover:bg-blue-50/80"
                >
                  <div className="text-[13px] font-medium truncate">{h.title}</div>
                  <div className="text-[12px] text-[#98a2b3] mt-0.5">{h.source}</div>
                </a>
              ))}
              {!aiNews?.headlines?.length && <p className="text-[12px] text-[#98a2b3] italic">Loading AI news…</p>}
            </div>
          </CardShell>

          {/* 5. News Updates */}
          <CardShell accent={MODULE_STYLE.news} letter="N" title="News Updates" agentCode="NOVA"
            footer={
              <>
                <Link href={`/chat?q=${encodeURIComponent("Give me today's top news briefing")}`} className={BTN_PRIMARY}>
                  <Newspaper className="w-3.5 h-3.5" />
                  Read briefing
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('Show me the latest AI and tech news')}`} className={BTN_SECONDARY}>
                  <Globe className="w-3.5 h-3.5" />
                  Tech news
                </Link>
              </>
            }
          >
            {news?.error ? (
              <p className="text-amber-600 text-[12px]">{news.error}</p>
            ) : topNewsHeadline ? (
              <a href={topNewsHeadline.url} target="_blank" rel="noopener noreferrer" className="block hover:underline">
                <div className="text-[13px] font-medium leading-snug">{topNewsHeadline.title}</div>
                <div className="text-[12px] text-[#98a2b3] mt-1">Top story in your daily briefing</div>
              </a>
            ) : (
              <p className="text-[12px] text-[#98a2b3] italic">Loading news…</p>
            )}
          </CardShell>

          {/* 6. Task & To-Do */}
          <CardShell
            accent={MODULE_STYLE.tasks}
            letter="R"
            title="Task & To-Do"
            agentCode="REX"
            badge={!tasks?.error ? <span className="text-[11.5px] text-[#667085] whitespace-nowrap">{tasks?.completionPercent ?? 0}% done</span> : undefined}
            footer={
              <>
                <Link href={`/chat?q=${encodeURIComponent('Create a new task')}`} className={BTN_PRIMARY}>
                  <ListTodo className="w-3.5 h-3.5" />
                  New task
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('List my pending tasks')}`} className={BTN_SECONDARY}>
                  <Check className="w-3.5 h-3.5" />
                  List
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('Prioritize my tasks')}`} className={BTN_SECONDARY}>
                  <Clock className="w-3.5 h-3.5" />
                  Prioritize
                </Link>
              </>
            }
          >
            {tasks?.error ? (
              <p className="text-amber-600 text-[12px]">{tasks.error}</p>
            ) : (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-[28px] font-semibold tracking-tight">{tasksPending}</span>
                  <span className="text-[12.5px] text-[#667085]">pending</span>
                </div>
                <div className="h-1 rounded-full bg-[#eef0f4] mt-3.5 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${tasks?.completionPercent ?? 0}%`, background: '#12b76a' }}
                  />
                </div>
                <div className="text-[12.5px] text-[#98a2b3] mt-2.5">
                  {tasks?.completed ?? 0} completed · {tasks?.total ?? 0} total
                </div>
                <div className="flex flex-col gap-2 mt-4">
                  {(tasks?.todayTasks ?? [])
                    .slice()
                    .sort((a: TaskItem, b: TaskItem) => {
                      const p: Record<string, number> = { high: 0, medium: 1, low: 2 };
                      return (p[a.priority] ?? 1) - (p[b.priority] ?? 1);
                    })
                    .slice(0, 3)
                    .map((t: TaskItem) => (
                      <Link
                        key={t.id}
                        href={`/chat?q=${encodeURIComponent(`Help me work on this task: ${t.title}`)}`}
                        className="block -mx-2 px-2 py-1 rounded-lg hover:bg-orange-50/80"
                      >
                        <div className="text-[13px] font-medium truncate">{t.title}</div>
                        <div className="text-[12px] text-[#98a2b3] mt-0.5 capitalize">
                          {t.priority} priority
                          {t.dueDate && ` · due ${formatInToronto(new Date(t.dueDate), { month: 'short', day: 'numeric' })}`}
                        </div>
                      </Link>
                    ))}
                  {!tasks?.todayTasks?.length && <p className="text-[12px] text-[#98a2b3] italic">Nothing due today</p>}
                </div>
              </>
            )}
          </CardShell>

          {/* 7. Knowledge Memory (spans 2 cols) */}
          <CardShell
            accent={MODULE_STYLE.memory}
            letter="M"
            title="Knowledge Memory"
            agentCode="MEMO"
            span2
            footer={
              <>
                <Link href={`/chat?q=${encodeURIComponent('Remember this for me')}`} className={BTN_PRIMARY}>
                  <Bookmark className="w-3.5 h-3.5" />
                  Store note
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('What do you remember about me?')}`} className={BTN_SECONDARY}>
                  <Brain className="w-3.5 h-3.5" />
                  Recall
                </Link>
              </>
            }
          >
            {notes?.error ? (
              <p className="text-amber-600 text-[12px]">{notes.error}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {dedupedNotes.slice(0, 3).map((n) => (
                  <div key={n.id}>
                    <div className="text-[13px] font-medium truncate">{n.title}</div>
                    <div className="text-[12px] text-[#98a2b3] truncate mt-0.5">{n.contentPreview}</div>
                  </div>
                ))}
                {!dedupedNotes.length && <p className="text-[12px] text-[#98a2b3] italic">Store notes &amp; contacts</p>}
              </div>
            )}
          </CardShell>

          {/* 8. Document Processing */}
          <CardShell
            accent={MODULE_STYLE.docs}
            letter="S"
            title="Document Processing"
            agentCode="SAGE"
            footer={
              <>
                <Link href="/chat" className={BTN_PRIMARY}>
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                </Link>
                <Link href={`/chat?q=${encodeURIComponent('Summarize my documents')}`} className={BTN_SECONDARY}>
                  <FileText className="w-3.5 h-3.5" />
                  Summarize
                </Link>
                <Link href="/chat" className={BTN_SECONDARY}>
                  <ScanLine className="w-3.5 h-3.5" />
                  Scan
                </Link>
              </>
            }
          >
            {documents?.error ? (
              <p className="text-amber-600 text-[12px]">{documents.error}</p>
            ) : !documents?.documents?.length ? (
              <div className="py-[22px] px-[18px] border border-dashed border-[#dcdfe4] rounded-[10px] text-center">
                <div className="text-[13px] font-medium text-[#344054]">Drop a file to analyze</div>
                <div className="text-[12px] text-[#98a2b3] mt-1">PDF, DOCX or images</div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {documents.documents.slice(0, 3).map((d) => (
                  <p key={d.id} className="text-[13px] truncate">
                    {d.filename}
                  </p>
                ))}
              </div>
            )}
          </CardShell>
        </div>

        <footer className="mt-7 text-[12px] text-[#98a2b3] text-center">
          MIA · Dashboard refreshes every 15s
        </footer>
      </main>
    </div>
  );
}
