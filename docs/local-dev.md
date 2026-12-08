# Local development

The deployment topology is: dashboard on Vercel (Hobby), state on Neon (free
Postgres), bot + scheduler on a small no-card VPS. There is no local
PocketBase, dashboard server, or proxy.

## Prerequisites

- Node.js 22 or newer
- pnpm 10
- Chromium headless shell (Playwright; used by listing scrapers and the JS-page fallback)
- `.env` at the repo root, copied from `.env.example` and filled in:

  ```bash
  cp .env.example .env
  chmod 600 .env
  ```

  Set `DATABASE_URL` (or `NEON_DATABASE_URL`) to your Neon connection string.

## Setup

```bash
pnpm install

# apply the Postgres schema (idempotent)
psql "$DATABASE_URL" -f packages/neon-db/migrations/001_collections.sql

# typecheck + full test suite
pnpm build
pnpm test
```

## What runs locally

| Component | Notes |
|-----------|-------|
| Scheduler | `pnpm dev:scheduler` (cron registry + poll/audit/GC jobs) |
| Bot | Discord gateway bot + reminders (from `apps/bot`) |

The dashboard (`apps/web`, Next.js App Router) is built with `pnpm --filter @zod/web build` and deployed on Vercel. Its 8 pages and 8 JSON endpoints are served from the Vercel deployment; locally they can be exercised with `next start`.

## Dashboard pages

The dashboard is a multi-page app (static HTML documents in `apps/web/public/`,
served via clean-route rewrites) plus JSON API routes under `/api/*`. One
concern per page, a shared sidebar/header, vanilla HTML/CSS/JS.

| Route | Page | Refresh |
|-------|------|---------|
| `/` | Overview — stage stats, pipeline kanban, live agent slots | poll |
| `/flow` | Pipeline Flow — the candidate kanban | poll |
| `/glass` | Machine Glass — every tool call, filterable, with a per-candidate trace drawer | poll |
| `/pools` | Pool Health — provider × model buckets | poll |
| `/boards` | Boards — 8 tabs of admitted opportunities | poll |
| `/audit` | Audit & Rejection — verdicts, tombstones | poll |
| `/sources` | Sources — per-adapter health | poll |
| `/system` | System — runtime, GC, scheduler jobs | poll |

Read-only by construction: every page and JSON endpoint is `GET`/`HEAD`, there
is no mutation endpoint, and the pipeline processes (not the dashboard) own
all writes.

### Machine glass events

`machine_events` (Neon Postgres) is the append-only machinery log behind the
Glass page. One row per machine operation — scheduler tick, dedup verdict,
fetch, sanitize, LLM attempt, 429 baton-pass, orchestrator verdict, tombstone,
Discord post, GC summary — with the agent, pipeline, tool, provider/model,
step, status, duration, and URL.

- Retention: 24h, cleared by the midnight GC like `agent_telemetry`.
- Never seeded. Writers are best-effort: a failed telemetry write never fails
  the pipeline step it observes.

### Discord announcement router

The bot reads every configured source announcement channel and reposts
on-topic messages into the existing topic channels. There is no audit step:
the original text, link, flyer, and `from <source server>` attribution are
forwarded, and a message with no link or flyer is still posted when it is
on-topic.

Flow:

1. `gateway-relay-poll` (bot, every 5m + 60s jitter) extracts `content`,
   embeds, link buttons, attachments, and images into `discord_inbox`
   (`status=pending`). Message IDs and normalized external links dedupe
   capture across sources.
2. `discord-triage` (scheduler, every 5m + 30s jitter) applies the chatter
   filter and weighted keyword classifier, then calls the shared `LlmRouter`
   only for ambiguous rows. It maps the verdict to a code-owned target
   channel and sets `status=classified`.
3. The next bot tick posts classified rows, re-uploads flyers to avoid
   expiring CDN URLs, and records `posted_message_id` /
   `status=posted`.

On first run for a source channel (no cursor row yet), the bot initializes
the cursor at the newest existing message and does **not** replay channel
history. Capture starts with the next new announcement. To re-capture recent
history deliberately, delete the `relay-cursor:<channelId>` row from
`agent_telemetry` and send a new announcement.

Relevant env:

```dotenv
DISCORD_RELAY_SOURCE_CHANNEL_ID=
DISCORD_RELAY_SOURCE_CHANNEL_ID_1=
DISCORD_RELAY_SOURCE_CHANNEL_ID_2=
DISCORD_RELAY_SOURCE_CHANNEL_ID_3=
DISCORD_RELAY_MIRROR_RAW=false   # optional debug copy to #raw-incoming-feeds
```

Applying `Manage Webhooks` in the source guilds lets the bot resolve the
original server/channel name from the follower webhook. Without it, posts
fall back to `from external server`; capture and reposting still work.
