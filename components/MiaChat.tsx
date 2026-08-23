'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { formatDateTimeToronto } from '@/lib/format-date';

type Message = {
  id: string;
  role: 'user' | 'mia';
  content: string;
  agents?: string[];
  sources?: string[];
  timestamp: Date;
};

type SidebarStats = {
  emailCount?: number;
  todaysTasks?: number;
  nextMeeting?: string;
};

const AGENT_COLORS: Record<string, string> = {
  ARIA: 'bg-blue-500/20 text-blue-300 border-blue-500/50',
  CAL: 'bg-purple-500/20 text-purple-300 border-purple-500/50',
  REX: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  NOVA: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50',
  SAGE: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  MEMO: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
};

function HeadsetIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
      <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
    </svg>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex gap-1">
      <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: '0ms' }} />
      <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: '150ms' }} />
      <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: '300ms' }} />
    </span>
  );
}

function FileIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="12" y1="18" x2="12" y2="12" />
      <line x1="9" y1="15" x2="15" y2="15" />
    </svg>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

const SIDEBAR_STATS_REFRESH_MS = 2 * 60 * 1000; // 2 minutes

export default function MiaChat({
  sidebarStats: sidebarStatsProp = {},
  apiUrl = '/api/chat',
  initialMessage = '',
  statsUrl = '/api/stats',
}: {
  sidebarStats?: SidebarStats;
  apiUrl?: string;
  initialMessage?: string;
  statsUrl?: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState(initialMessage);
  const [isLoading, setIsLoading] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{ name: string; base64: string; type: string } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sidebarStats, setSidebarStats] = useState<SidebarStats>(sidebarStatsProp);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const autoSentRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  if (sessionIdRef.current === null) {
    sessionIdRef.current = `session-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  }
  const sessionId = sessionIdRef.current;

  useEffect(() => {
    setSidebarStats((prev) => ({
      ...prev,
      ...(sidebarStatsProp.emailCount !== undefined && { emailCount: sidebarStatsProp.emailCount }),
      ...(sidebarStatsProp.todaysTasks !== undefined && { todaysTasks: sidebarStatsProp.todaysTasks }),
      ...(sidebarStatsProp.nextMeeting !== undefined && { nextMeeting: sidebarStatsProp.nextMeeting }),
    }));
  }, [sidebarStatsProp.emailCount, sidebarStatsProp.todaysTasks, sidebarStatsProp.nextMeeting]);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(statsUrl);
        if (res.ok) {
          const data = await res.json();
          setSidebarStats((prev) => ({
            ...prev,
            emailCount: data.emailCount !== undefined ? data.emailCount : prev.emailCount,
            todaysTasks: data.todaysTasks !== undefined ? data.todaysTasks : prev.todaysTasks,
            nextMeeting: data.nextMeeting !== undefined ? data.nextMeeting : prev.nextMeeting,
          }));
        }
      } catch {
        // keep previous stats on failure
      }
    };
    fetchStats();
    const interval = setInterval(fetchStats, SIDEBAR_STATS_REFRESH_MS);
    return () => clearInterval(interval);
  }, [statsUrl]);

  const sendMessage = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text && !attachedFile) return;
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text || (attachedFile ? `Upload ${attachedFile.name}` : ''),
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setAttachedFile(null);
    setIsLoading(true);

    const body: { message: string; sessionId: string; fileBase64?: string; filename?: string; fileType?: string } = {
      message: text || (attachedFile ? `I'm uploading a document: ${attachedFile.name}. Please process it.` : ''),
      sessionId,
    };
    if (attachedFile) {
      body.fileBase64 = attachedFile.base64;
      body.filename = attachedFile.name;
      body.fileType = attachedFile.type;
    }

    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data.error ?? (res.status === 429 ? 'Too many requests. Please wait a minute.' : 'Request failed');
        throw new Error(msg);
      }
      if (contentType.includes('application/json')) {
        const data = await res.json();
        const agents = data.agentsUsed ?? data.routingDecisions?.map((d: { agent: string }) => d.agent) ?? [];
        const miaMessage: Message = {
          id: `mia-${Date.now()}`,
          role: 'mia',
          content: data.response ?? data.reply ?? 'No response.',
          agents,
          sources: data.sources,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, miaMessage]);
        return;
      }
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) {
        setMessages((prev) => [...prev, { id: `mia-${Date.now()}`, role: 'mia', content: 'No response.', timestamp: new Date() }]);
        return;
      }
      const streamMessageId = `mia-${Date.now()}`;
      setMessages((prev) => [...prev, { id: streamMessageId, role: 'mia', content: '', timestamp: new Date() }]);
      let accumulated = '';
      const META = '\n__MIA_META__\n';
      let resolved = false;
      while (true) {
        const { done, value } = await reader.read();
        if (value) accumulated += decoder.decode(value, { stream: true });
        const metaIdx = accumulated.indexOf(META);
        if (metaIdx !== -1) {
          const reply = accumulated.slice(0, metaIdx).trim();
          const metaJson = accumulated.slice(metaIdx + META.length).trim();
          let agents: string[] = [];
          let sources: string[] = [];
          try {
            const meta = JSON.parse(metaJson) as { agentsUsed?: string[]; sources?: string[] };
            agents = meta.agentsUsed ?? [];
            sources = meta.sources ?? [];
          } catch {
            // ignore
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamMessageId ? { ...m, content: reply, agents, sources } : m
            )
          );
          resolved = true;
          break;
        }
        setMessages((prev) =>
          prev.map((m) => (m.id === streamMessageId ? { ...m, content: accumulated } : m))
        );
        if (done) break;
      }
      if (!resolved && accumulated) {
        setMessages((prev) =>
          prev.map((m) => (m.id === streamMessageId ? { ...m, content: accumulated.trim() } : m))
        );
      }
    } catch (err) {
      const errorContent = err instanceof Error ? err.message : 'Something went wrong.';
      setMessages((prev) => [
        ...prev,
        {
          id: `mia-${Date.now()}`,
          role: 'mia',
          content: `Sorry, I couldn’t complete that: ${errorContent}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [input, attachedFile, apiUrl, sessionId]);

  useEffect(() => {
    if (!initialMessage || autoSentRef.current === initialMessage) return;
    autoSentRef.current = initialMessage;
    setInput(initialMessage);
    sendMessage(initialMessage);
  }, [initialMessage, sendMessage]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleFileSelect = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(',')[1] ?? '';
      setAttachedFile({ name: file.name, base64, type: file.type });
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  return (
    <div className="flex h-screen bg-[#0d0d12] text-gray-100 font-sans antialiased">
      {/* Left sidebar */}
      <aside className="w-64 flex-shrink-0 border-r border-white/10 bg-[#12121a] p-4 flex flex-col gap-6">
        <div className="flex items-center gap-2 pb-3 border-b border-white/10">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-violet-500 to-blue-600 flex items-center justify-center">
            <HeadsetIcon className="w-5 h-5 text-white" />
          </div>
          <span className="font-semibold bg-gradient-to-r from-violet-300 to-blue-300 bg-clip-text text-transparent">MIA</span>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <p className="text-xs uppercase tracking-wider text-gray-500 mb-1">Email</p>
            <p className="text-lg font-medium text-violet-200">{sidebarStats.emailCount ?? '—'}</p>
            <p className="text-xs text-gray-500">unread</p>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <p className="text-xs uppercase tracking-wider text-gray-500 mb-1">Today&apos;s tasks</p>
            <p className="text-lg font-medium text-blue-200">{sidebarStats.todaysTasks ?? '—'}</p>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <p className="text-xs uppercase tracking-wider text-gray-500 mb-1">Next meeting</p>
            <p className="text-sm font-medium text-cyan-200 truncate">{sidebarStats.nextMeeting ?? '—'}</p>
          </div>
        </div>
      </aside>

      {/* Main chat */}
      <main className="flex-1 flex flex-col min-w-0 bg-gradient-to-b from-[#0d0d12] to-[#0f0f18]">
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center px-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-600/20 border border-violet-500/30 flex items-center justify-center mb-4">
                <HeadsetIcon className="w-8 h-8 text-violet-400" />
              </div>
              <h2 className="text-xl font-semibold text-white mb-1">MIA – My Intelligent Assistant</h2>
              <p className="text-gray-400 text-sm max-w-sm">Ask me about email, calendar, tasks, research, documents, or memory. Type below or drop a file.</p>
            </div>
          )}
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              {msg.role === 'mia' && (
                <div className="w-10 h-10 rounded-full flex-shrink-0 bg-gradient-to-br from-violet-600 to-blue-700 border-2 border-violet-500/50 flex items-center justify-center">
                  <HeadsetIcon className="w-5 h-5 text-white" />
                </div>
              )}
              <div
                className={`max-w-[75%] rounded-2xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                    : 'bg-white/5 border border-white/10 text-gray-200'
                }`}
              >
                {msg.role === 'mia' && msg.agents && msg.agents.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {msg.agents.map((agent) => (
                      <span
                        key={agent}
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${AGENT_COLORS[agent] ?? 'bg-gray-500/20 text-gray-400 border-gray-500/50'}`}
                      >
                        {agent}
                      </span>
                    ))}
                  </div>
                )}
                <div className="prose prose-invert prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0">
                  {msg.role === 'mia' ? (
                    <ReactMarkdown
                      components={{
                        a: ({ href, children }) => (
                          <a href={href} target="_blank" rel="noopener noreferrer" className="text-violet-300 hover:text-violet-200 underline">
                            {children}
                          </a>
                        ),
                      }}
                    >
                      {msg.content}
                    </ReactMarkdown>
                  ) : (
                    <p className="whitespace-pre-wrap m-0">{msg.content}</p>
                  )}
                </div>
                {msg.role === 'mia' && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-white/10">
                    <p className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Sources</p>
                    <ul className="list-none p-0 m-0 space-y-1">
                      {msg.sources.slice(0, 10).map((src, i) => (
                        <li key={i}>
                          <a href={src} target="_blank" rel="noopener noreferrer" className="text-cyan-300 hover:text-cyan-200 text-xs truncate block max-w-full">
                            {src}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-[10px] text-gray-500 mt-2" title="Eastern Time (Toronto, Canada)">
                  {formatDateTimeToronto(msg.timestamp)}
                </p>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex gap-3">
              <div className="w-10 h-10 rounded-full flex-shrink-0 bg-gradient-to-br from-violet-600 to-blue-700 border-2 border-violet-500/50 flex items-center justify-center">
                <HeadsetIcon className="w-5 h-5 text-white" />
              </div>
              <div className="rounded-2xl px-4 py-3 bg-white/5 border border-white/10 text-gray-400">
                MIA is thinking
                <ThinkingDots />
              </div>
            </div>
          )}
        </div>

        {/* Input area */}
        <div
          className="border-t border-white/10 p-4 bg-[#0d0d12]/80 backdrop-blur"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          {attachedFile && (
            <div className="mb-2 flex items-center gap-2 text-sm text-violet-300">
              <FileIcon className="w-4 h-4" />
              <span>{attachedFile.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="text-gray-500 hover:text-red-400 ml-1"
              >
                ×
              </button>
            </div>
          )}
          <div
            className={`flex gap-2 items-end rounded-xl border bg-white/5 transition-colors ${
              isDragging ? 'border-violet-500/50 bg-violet-500/10' : 'border-white/10'
            }`}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isDragging ? 'Drop file here…' : 'Message MIA… (Enter to send, Shift+Enter for new line)'}
              rows={1}
              className="flex-1 min-h-[44px] max-h-32 resize-none bg-transparent px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-0"
              disabled={isLoading}
            />
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.txt,.docx,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelect(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-3 text-gray-400 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-colors"
              title="Upload file"
            >
              <FileIcon className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={isLoading || (!input.trim() && !attachedFile)}
              className="p-3 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              title="Send"
            >
              <SendIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
