# MIA — My Intelligent Assistant

> A multi-agent AI personal assistant built with Next.js 14, OpenAI GPT-4o, and Prisma.
> One chat interface that manages your email, calendar, tasks, research, documents, and memory — a single orchestrator routes each request to the right specialist agent.

## What is MIA?

MIA is a personal-assistant app built around one orchestrator ("MIA Core") that routes each user message to a specialist sub-agent, each with its own tools, prompts, and (where relevant) external API integration:

| Agent | Handles |
|---|---|
| **ARIA** | Email — read, draft, and send via the Gmail API |
| **CAL** | Calendar — events, reminders, availability via Google Calendar |
| **REX** | Tasks & to-dos — create, list, complete, prioritize |
| **NOVA** | Research & news — live web search via Perplexity's Search API |
| **MEMO** | Memory — notes, contacts, and rolling conversation context |
| **SAGE** | Documents — PDF/DOCX extraction and summarization |

A `/api/dashboard` widget view surfaces live state from all six agents (unread count, today's events, pending tasks, etc.) in one screen; `/chat` is the unified conversational interface that ties them together.

### A short honest note

This project started as hands-on R&D into multi-agent orchestration: one router, several specialist agents with isolated tools and prompts, shared session memory, and per-agent graceful degradation when an integration isn't configured. Building and iterating on MIA's routing, session-context, and tool-calling patterns is what led directly to the 4-Brain AI development architecture I use across my other AI engineering work.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment variables
cp .env.example .env.local
#    → Open .env.local and fill in at minimum DATABASE_URL and OPENAI_API_KEY

# 3. Generate the Prisma client and run migrations
npm run db:generate
npm run db:migrate -- --name init

# 4. Start the development server
npm run dev
#    → Open http://localhost:3000
```

---

## Tech Stack

- **Next.js 14** (App Router) + **TypeScript**
- **Prisma 7** with the `better-sqlite3` driver adapter — SQLite-backed today; the schema's datasource provider is currently hardcoded to `sqlite`, so a Postgres swap would need a schema + adapter change, not just a different `DATABASE_URL`.
- **OpenAI GPT-4o** — powers the orchestrator and every specialist agent (`lib/agent-registry.ts` → `DEFAULT_AGENT_MODEL`)
- **Perplexity Search API** — powers NOVA's web search and news headlines
- **Google Gmail API** and **Google Calendar API** — power ARIA and CAL, via OAuth2

---

## Environment Variables

### Required

| Variable | Description |
|---|---|
| `DATABASE_URL` | Prisma connection string. Use `file:./dev.db` for local SQLite. |
| `OPENAI_API_KEY` | OpenAI secret key — powers every agent. |

### Optional (enable specific agents)

| Variable | Agent | Description |
|---|---|---|
| `PERPLEXITY_API_KEY` | NOVA | Perplexity Search API key — powers web search & news. Without it, NOVA's search calls fail gracefully (no crash, just no results). |
| `GMAIL_CLIENT_ID` | ARIA / CAL | Google OAuth2 client ID |
| `GMAIL_CLIENT_SECRET` | ARIA / CAL | Google OAuth2 client secret |
| `GMAIL_REFRESH_TOKEN` | ARIA / CAL | Long-lived refresh token (shared by Gmail and Calendar) |
| `GOOGLE_CALENDAR_ID` | CAL | Calendar ID (usually your Gmail address) |
| `NEXT_PUBLIC_APP_URL` | App | Public base URL (default: `http://localhost:3000`) |
| `RATE_LIMIT_RPM` | App | Max chat requests / min / session (default: `30`) |

### Reserved, not yet wired up

`GMAIL_USER_EMAIL` and `SESSION_SECRET` are declared in `.env.example` but not currently read by any code path — safe to leave blank. Kept as placeholders for planned use (attributing the managed Gmail address, signing session IDs).

---

## Getting an OpenAI API Key

1. Go to [https://platform.openai.com/signup](https://platform.openai.com/signup) and create an account.
2. Navigate to **API Keys** → [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys).
3. Click **Create new secret key**, give it a name (e.g. `mia-local`), and copy it.
4. Paste the value into `OPENAI_API_KEY` in your `.env.local`.
5. Make sure your account has a payment method added under **Billing** or you are on a free-tier plan with credits.

> **Model used:** `gpt-4o` is the single default model for the orchestrator and all specialist agents (`lib/agent-registry.ts` → `DEFAULT_AGENT_MODEL`).

---

## Web Search & News — NOVA Research Agent

NOVA calls **Perplexity's Search API** for both general web search and news headlines (`tools/research-tools.ts`).

1. Get a key at [https://www.perplexity.ai/settings/api](https://www.perplexity.ai/settings/api).
2. Paste it into `PERPLEXITY_API_KEY` in `.env.local`.

Without a key, NOVA's tool calls return `success: false` and MIA reports it couldn't find results — the app doesn't crash, that agent just can't do anything useful.

---

## Gmail OAuth2 — ARIA Email Agent

ARIA reads, drafts, and sends email via the Gmail API using OAuth2.

### Step-by-step

1. **Create a Google Cloud project**
   - Go to [https://console.cloud.google.com/](https://console.cloud.google.com/).
   - Click **Select a project → New Project**. Name it `mia-assistant`.

2. **Enable the Gmail API**
   - In your project, go to **APIs & Services → Library**.
   - Search for **Gmail API** and click **Enable**.

3. **Create an OAuth2 client**
   - Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Add `http://localhost:3003/oauth2callback` as an Authorized redirect URI (used by the local token script below).
   - Copy the **Client ID** and **Client Secret** into `.env.local`.

4. **Configure the OAuth consent screen**
   - Go to **OAuth consent screen**.
   - Choose **External**, fill in the app name (`MIA`), your email, and click Save.
   - Under **Scopes**, add:
     ```
     https://www.googleapis.com/auth/gmail.readonly
     https://www.googleapis.com/auth/gmail.send
     https://www.googleapis.com/auth/gmail.modify
     https://www.googleapis.com/auth/calendar
     https://www.googleapis.com/auth/calendar.events
     ```
   - Add your Gmail address as a **Test user**.

5. **Get a refresh token**
   ```bash
   npm run get-token
   ```
   This runs `scripts/get-gmail-token.ts`, which opens your browser to Google's consent screen, catches the OAuth callback on `localhost:3003`, and writes `GMAIL_REFRESH_TOKEN` into `.env.local` for you automatically. It requests all five scopes above in one grant (Gmail + Calendar), so one run covers ARIA and CAL.

---

## Google Calendar API — CAL Agent

CAL uses the **same OAuth2 client and refresh token** as Gmail — no separate credentials needed.

1. **Enable the Calendar API**
   - In Google Cloud Console → **APIs & Services → Library**.
   - Search for **Google Calendar API** and click **Enable**.
2. **Find your Calendar ID**
   - Go to [https://calendar.google.com/](https://calendar.google.com/).
   - Click the **⋮** menu next to your calendar → **Settings and sharing**.
   - Scroll to **Integrate calendar** and copy the **Calendar ID**.
   - For your primary calendar this is just your Gmail address.
   - Paste into `GOOGLE_CALENDAR_ID` in `.env.local`.

---

## Running Locally

```bash
# Full reset (wipe DB and re-migrate) — no package.json script for this one
npx prisma migrate reset

# Apply new migrations after schema changes
npm run db:migrate -- --name <migration-name>

# Push schema changes without creating a migration file
npm run db:push

# Open Prisma Studio to inspect the database
npm run db:studio

# Start dev server with hot reload
npm run dev

# Lint
npm run lint

# Production build
npm run build
npm run start
```

---

## Chat Route — Session Context

The `/api/chat` route passes `sessionId` into `runMiaCore` via a `contextWithSession` object:

```ts
// app/api/chat/route.ts (simplified)
const contextWithSession = {
  ...context,
  sessionId,                          // unique per browser session
  recentContext: await MEMO.getRecentContext(sessionId, 5),
};

const result = await runMiaCore(message, contextWithSession);
```

This means **MEMO receives the last 5 conversation summaries** for every request, so MIA can reference earlier messages without re-reading the full history. After each exchange the route calls `MEMO.storeConversationContext(sessionId, summary)` to keep the rolling window up to date.

---

## Project Structure

```
mia-assistant/
├── app/
│   ├── page.tsx                  # Redirects → /dashboard
│   ├── dashboard/page.tsx        # Widget dashboard
│   └── api/
│       ├── chat/route.ts         # Main chat API (streaming)
│       ├── dashboard/route.ts    # Aggregated widget data for the dashboard
│       └── stats/route.ts        # Lightweight live counters
├── agents/
│   ├── mia-core.ts               # Orchestrator — routes to sub-agents
│   ├── aria-email-agent.ts       # ARIA  — Email management
│   ├── cal-calendar-agent.ts     # CAL   — Calendar & scheduling
│   ├── rex-task-agent.ts         # REX   — Tasks & to-dos
│   ├── nova-research-agent.ts    # NOVA  — Research & news
│   ├── memo-memory-agent.ts      # MEMO  — Notes, contacts, memory
│   └── sage-document-agent.ts    # SAGE  — Document processing
├── tools/
│   ├── email-tools.ts
│   ├── calendar-tools.ts
│   ├── task-tools.ts
│   ├── research-tools.ts
│   ├── memory-tools.ts
│   └── document-tools.ts
├── lib/
│   ├── agent-registry.ts         # Exports all agents + metadata
│   ├── gmail.ts / calendar.ts    # Google OAuth2 client construction
│   ├── prisma.ts                 # Prisma client (better-sqlite3 adapter)
│   └── session-manager.ts        # Session ID generation & rate limiting
├── components/
│   └── MiaChat.tsx               # Chat UI component
├── scripts/
│   └── get-gmail-token.ts        # One-time OAuth2 token helper (npm run get-token)
├── prisma/
│   └── schema.prisma             # DB schema (Tasks, Notes, Contacts …)
├── .env.example                  # ← template for environment variables
├── .env.local                    # ← your actual secrets (git-ignored)
└── README.md
```

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js dev server on port 3000 |
| `npm run build` | Production build (compile + type-check) |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run get-token` | Get Gmail/Calendar OAuth2 refresh token |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:migrate` | Apply schema changes to local DB (create + run a migration) |
| `npm run db:push` | Push schema changes without creating a migration file |
| `npm run db:studio` | Visual DB browser |
| `npx prisma migrate reset` | Wipe and re-seed local DB (no package.json script for this) |

---

*Built with Next.js 14 · TypeScript · OpenAI GPT-4o · Prisma 7 · Perplexity Search API*
