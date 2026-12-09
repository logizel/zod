# Zod — Autonomous Opportunity-Intelligence Swarm

Zod is a self-hosted, 24/7 autonomous multi-agent system that discovers, audits, deduplicates, and routes high-signal technical opportunities across three parallel pipelines: tech events/hackathons, fresher/intern jobs, and zero-cost developer perks. It exposes a split-channel interface: a Discord bot for routed alerts across 10 channels plus a read-only web telemetry dashboard (polling, no auth wall in v1).

**Core Value:** Only verified, deduplicated, high-signal opportunities reach Discord — every online event has audited cash ≥₹1,00,000 or a real perk with India shipping, every job is true 0–1yr/intern, every alert links the official source.

## Constraints

- **Cost**: Zero monthly infra + LLM — permanent free tiers only
- **Compute**: Discord bot + scheduler on a small always-on no-card VPS (Altare Always Free — 6 GB / 150% CPU / 10 GB disk — is the verified option), 24/7; dashboard pages + JSON APIs on Vercel (Hobby); state on Neon (free Postgres)
- **Hop**: Link-Hopper hard max 2 hops (Feed → Aggregator → Official/ATS)
- **Browser**: 1 shared instance, max 2–3 queued tabs, media loading off
- **Polling**: Events 15–30m, DK/Udupi 2–4h, Jobs 30–60m, X/LI 45–90m jitter
- **Compliance**: Discord Gateway only, burner-cookie X/LI with human pacing
- **Prize**: Online events need verified liquid cash ≥₹1,00,000 (credits/vouchers stripped); swag must ship India/global

## Architecture

```
┌─────────────┐      ┌──────────────────┐
│   Discord   │◄────►│   Bot Process    │──┐
│   Gateway   │      │ (gateway + relay │  │
│             │      │  + reminders)    │  │
└─────────────┘      └──────────────────┘  │
                                           ▼
                                ┌──────────────────┐
                                │  Neon (Postgres) │
                                │  7 tables:       │
                                │  opportunities,  │
                                │  telemetry,      │
                                │  machine_events, │
                                │  scratchpad,     │
                                │  tombstones,     │
                                │  taste_rules,    │
                                │  discord_inbox   │
                                └──────────────────┘
                                   ▲            ▲
                                   │            │
                    ┌──────────────┘            └──────────────┐
                    │                                          │
          ┌──────────────────┐                     ┌──────────────────┐
          │   Scheduler      │                     │  Dashboard       │
          │ (polling + audit │                     │  (Vercel/Next.js │
          │  drain + GC +    │                     │   read-only,     │
          │  bucket timers)  │                     │   polls JSON)    │
          └──────────────────┘                     └──────────────────┘
```

There is no PocketBase, no Cloudflare Tunnel, and no SSE. Neon is the single store; the dashboard is stateless and never writes.

### Process Ownership

| Process | Responsibilities |
|---------|-----------------|
| **Bot** | Discord gateway, audited-row router, relay, reminders, delivery jobs |
| **Scheduler** | Polling, audit drain, GC, headless bucket timers |
| **Dashboard** | Read-only boards + telemetry (polls Neon; no writes, no Discord) |

## Technology Stack

- Node.js 22 LTS (Iron) + TypeScript ~5.9 + pnpm workspaces 10.x
- discord.js v14 — Discord Gateway bot
- Neon (free Postgres) — single durable store (opportunities, telemetry, tombstones, taste rules) via `@neondatabase/serverless`
- Next.js 15 + React 19 — Vercel dashboard (8 pages + 8 JSON route handlers, polling only, no SSE)
- Playwright Chromium (headless shell) — shared browser for JS-heavy portals
- kelektiv/node-cron v4 — poll schedulers with noOverlap + jitter
- zod v4 — runtime validation
- pino — structured logging

## Monorepo Layout

```
apps/
  bot/             Discord bot (gateway + router + relay + reminders)
  scheduler/       Cron registry + poll/audit/GC jobs + ops alerts
  web/             Next.js dashboard (App Router) — pages + JSON API routes
packages/
  config/          Env schema (zod) + parse
  dedup/           Fingerprinting + merger
  discord-router/  Portal scrapers + gateway + bookmark + taste ingest
  llm/             LlmRouter + Groq/OpenAI-compatible adapters
  logger/          pino wrapper
  net-guard/       SSRF/URL guard shared by fetchers and portals
  neon-db/         Neon (Postgres) data access: PocketBase-compatible client + schemas + writers
  orchestrator/    Audit pipeline (rule pack → router → gates → write/tombstone)
  scheduler/       Cron registry + GC + ops alerts (package name @zod/scheduler-registry)
  browser/         Shared Playwright instance + tab queue (injected, never imported by sanitize)
  sanitize/        Direct HTTP → Jina → injected browser; cheerio/turndown sanitize
```

## Quick Start

### Prerequisites

- Node.js 22+
- pnpm 10
- Chromium headless shell (Playwright; used by listing scrapers and the JS-page fallback)
- `.env` file (copy from `.env.example` and fill in credentials; set `DATABASE_URL` to your Neon connection string)

### Install

```bash
pnpm install

# Chromium headless shell (skip --with-deps on hosts without apt)
pnpm --filter @zod/browser exec playwright-core install --with-deps --only-shell chromium
```

### Database schema (Neon, idempotent SQL)

```bash
# apply packages/neon-db/migrations/001_collections.sql to Neon
psql "$DATABASE_URL" -f packages/neon-db/migrations/001_collections.sql
```

### Build

```bash
pnpm build
```

### Test

```bash
# Root test suite (all packages)
pnpm test
```

### Local Development Stack

The dashboard is deployed on Vercel (Hobby); state lives on Neon (free Postgres).
Locally you need only the bot + scheduler (Node processes) and the Neon connection
string in `.env` (`DATABASE_URL`).

```bash
# Start scheduler and bot from source
pnpm dev:scheduler
```

## Pipelines

| Pipeline | Source | Cadence | Channel |
|----------|--------|---------|---------|
| events | CLIST, CTFtime, Devfolio, Devpost, Luma, Meetup, Unstop | 15–30m | #🔥-priority-sys-cp-sec / #-online-1lakh-plus |
| jobs | Greenhouse, Ashby, etc. | 30–60m | #💼-jobs-sys-cloud / #💼-jobs-general |
| local | DK/Udupi domains | 2–4h | #📍-local-dk-udupi |
| social | X/LinkedIn (burner cookies) | 45–90m jitter | #⏳-early-tba-radar / #-online-1lakh-plus |
| loot | Perk-carrying events | N/A (divert) | #🎁-loot |

## GC (MEM-05)

Midnight garbage collector:
- Deletes `agent_telemetry` rows older than 24h
- Clears `opportunities.description_raw` 24h after `end_date` or 48h after rejection
- Never touches `tombstone_ledger` or `taste_rules`
- Persists last-success marker in `agent_telemetry` slot `gc-last-success`
- Raises 25h-missing alert to #🛠-ops-health via Discord REST

## LLM Ladder

Tier 1 (free): Groq `openai/gpt-oss-120b`
Tier 2 (overflow, key-gated): Mistral, Z.ai, NVIDIA NIM, OpenRouter :free

Tier-2 adapters are constructed only when their provider API key is configured. Missing keys mean those buckets are skipped entirely — never attempted.

## License

MIT