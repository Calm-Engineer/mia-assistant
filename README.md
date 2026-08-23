# MIA — My Intelligent Assistant

> A multi-agent AI personal assistant built with Next.js 14, OpenAI GPT-4o, and Prisma.  
> One chat interface that manages your email, calendar, tasks, research, documents, and memory. **GPT-4o** powers the orchestrator and every specialist agent.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment variables
cp .env.example .env.local
#    → Open .env.local and fill in at minimum DATABASE_URL and OPENAI_API_KEY

# 3. Generate the Prisma client and run migrations
npx prisma generate
npx prisma migrate dev --name init

# 4. Start the development server
npm run dev
#    → Open http://localhost:3000
```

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
| `GMAIL_CLIENT_ID` | ARIA | Google OAuth2 client ID |
| `GMAIL_CLIENT_SECRET` | ARIA | Google OAuth2 client secret |
| `GMAIL_REFRESH_TOKEN` | ARIA | Long-lived refresh token for Gmail |
| `GMAIL_USER_EMAIL` | ARIA | Gmail address MIA manages |
| `GOOGLE_CALENDAR_ID` | CAL | Calendar ID (usually your Gmail address) |
| `NEXT_PUBLIC_APP_URL` | App | Public base URL (default: `http://localhost:3000`) |
| `SESSION_SECRET` | App | Secret used to sign session IDs |
| `RATE_LIMIT_RPM` | App | Max chat requests / min / session (default: `30`) |

---

## Getting an OpenAI API Key

1. Go to [https://platform.openai.com/signup](https://platform.openai.com/signup) and create an account.
2. Navigate to **API Keys** → [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys).
3. Click **Create new secret key**, give it a name (e.g. `mia-local`), and copy it.
4. Paste the value into `OPENAI_API_KEY` in your `.env.local`.
5. Make sure your account has a payment method added under **Billing** or you are on a free-tier plan with credits.

> **Model used:** `gpt-4o` (GPT-4o) is the official brain of MIA — used by the orchestrator and all specialist agents. You can change the default in `lib/agent-registry.ts` via `DEFAULT_AGENT_MODEL`.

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
   - Add `http://localhost:3000` as an Authorized redirect URI.
   - Download the JSON or copy the **Client ID** and **Client Secret** into `.env.local`.

4. **Configure the OAuth consent screen**
   - Go to **OAuth consent screen**.
   - Choose **External**, fill in the app name (`MIA`), your email, and click Save.
   - Under **Scopes**, add:
     ```
     https://www.googleapis.com/auth/gmail.readonly
     https://www.googleapis.com/auth/gmail.send
     https://www.googleapis.com/auth/gmail.modify
     ```
   - Add your Gmail address as a **Test user**.

5. **Get a refresh token**
   - Install the Google auth helper once:
     ```bash
     npx ts-node scripts/get-gmail-token.ts
     ```
     *(This script is pre-generated at `/scripts/get-gmail-token.ts` — it opens a browser, asks you to sign in, and prints the refresh token.)*
   - Paste the printed token into `GMAIL_REFRESH_TOKEN` in `.env.local`.
   - Set `GMAIL_USER_EMAIL` to the Gmail address you authenticated with.

---

## Google Calendar API — CAL Agent

CAL uses the **same OAuth2 client** you created for Gmail.

1. **Enable the Calendar API**
   - In Google Cloud Console → **APIs & Services → Library**.
   - Search for **Google Calendar API** and click **Enable**.

2. **Add the Calendar scope to your OAuth consent screen**
   ```
   https://www.googleapis.com/auth/calendar
   https://www.googleapis.com/auth/calendar.events
   ```
   Then re-run the token script to get an updated refresh token that includes the Calendar scope.

3. **Find your Calendar ID**
   - Go to [https://calendar.google.com/](https://calendar.google.com/).
   - Click the **⋮** menu next to your calendar → **Settings and sharing**.
   - Scroll to **Integrate calendar** and copy the **Calendar ID**.
   - For your primary calendar this is just your Gmail address.
   - Paste into `GOOGLE_CALENDAR_ID` in `.env.local`.

---

## Web Search & News — NOVA Research Agent (FREE)

NOVA uses DuckDuckGo for all web searches and news lookups. No API key or account required. Works out of the box.

---

## Running Locally

```bash
# Full reset (wipe DB and re-migrate)
npx prisma migrate reset

# Apply new migrations after schema changes
npx prisma migrate dev --name <migration-name>

# Open Prisma Studio to inspect the database
npx prisma studio

# Start dev server with hot reload
npm run dev

# Type-check only
npm run type-check

# Lint
npm run lint

# Production build
npm run build
npm run start
```

> **Build note:** If `npm run build` is interrupted by a timeout, simply run it again.  
> The only change after the last successful run was fixing `Map` iteration in  
> `session-manager.ts` — replaced `map.forEach` with `Array.from(map).forEach`.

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
│       └── chat/route.ts         # Main chat API (streaming)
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
│   └── session-manager.ts        # Session ID generation & tracking
├── memory/
│   └── conversation-store.ts     # In-session conversation cache
├── components/
│   └── MiaChat.tsx               # Chat UI component
├── scripts/
│   └── get-gmail-token.ts        # One-time OAuth2 token helper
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
| `npm run build` | Production build (compile + lint) |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run type-check` | Run `tsc --noEmit` |
| `npx prisma studio` | Visual DB browser |
| `npx prisma migrate dev` | Apply schema changes to local DB |
| `npx prisma migrate reset` | Wipe and re-seed local DB |
| `npx ts-node scripts/get-gmail-token.ts` | Get Gmail/Calendar OAuth2 refresh token |

---

## Agent Quick Reference

| Agent | File | Handles |
|---|---|---|
| **MIA Core** | `mia-core.ts` | Orchestration & routing |
| **ARIA** | `aria-email-agent.ts` | Email read / draft / send |
| **CAL** | `cal-calendar-agent.ts` | Events, reminders, availability |
| **REX** | `rex-task-agent.ts` | Tasks, deadlines, to-dos |
| **NOVA** | `nova-research-agent.ts` | Web search, news, reports |
| **MEMO** | `memo-memory-agent.ts` | Notes, contacts, session memory |
| **SAGE** | `sage-document-agent.ts` | PDF/DOCX extract, summarize |

---

*Built with Next.js 14 · OpenAI GPT-4o · Prisma · Vercel AI SDK*