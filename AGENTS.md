<!-- GSD:project-start source:PROJECT.md -->

## Project

**Zod (Autonomous Opportunity-Intelligence Swarm)**

Zod is a self-hosted, 24/7 autonomous multi-agent system that discovers, audits, deduplicates, and routes high-signal technical opportunities across three parallel pipelines: tech events/hackathons, fresher/intern jobs, and zero-cost developer perks. It exposes a split-channel interface: a Discord bot for routed alerts across 10 channels plus a read-only web telemetry dashboard (polling, no auth wall in v1).

**Core Value:** Only verified, deduplicated, high-signal opportunities reach Discord — every online event has audited cash ≥₹1,00,000 or a real perk with India shipping, every job is true 0–1yr/intern, every alert links the official source.

### Constraints

- **Cost**: Zero monthly infra + LLM — permanent free tiers only
- **Compute**: Discord bot + scheduler on a small always-on no-card VPS (Altare Always Free — 6 GB / 150% CPU / 10 GB disk — is the verified option), 24/7; dashboard pages + JSON APIs on Vercel (Hobby); state on Neon (free Postgres)
- **Hop**: Link-Hopper hard max 2 hops (Feed → Aggregator → Official/ATS)
- **Browser**: 1 shared instance, max 2–3 queued tabs, media loading off
- **Polling**: Events 15–30m, DK/Udupi 2–4h, Jobs 30–60m, X/LI 45–90m jitter
- **Compliance**: Discord Gateway only, burner-cookie X/LI with human pacing
- **Prize**: Online events need verified liquid cash ≥₹1,00,000 (credits/vouchers stripped); swag must ship India/global

<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->

## Technology Stack

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js LTS | `22.x` (Iron) | Bot + scrapers + scheduler runtime | Current LTS on ARM64 with native `fetch`/`AbortSignal` and full `playwright`/`discord.js` support. Node 22 is the floor for `discord.js` v14 voice/Undici paths; do NOT pin Node 18/20 — EOL pressure and slower Undici. Confidence: HIGH |
| TypeScript | `~5.9` | Single language across bot, scrapers, dashboard | Strict-mode TS + `zod` inference kills an entire class of scraper-shape bugs (ATS JSON varies per portal). One toolchain for ARM VM, no Python sidecar to babysit. Confidence: HIGH |
| pnpm workspaces | `10.x` | TS monorepo package manager | Fastest installs on a thin ARM VM, content-addressable store saves disk (200GB boot volume is generous but keep it lean), strict `node_modules` isolation catches phantom imports across `apps/*` / `packages/*`. npm workspaces is the fallback; avoid yarn v1 (dead) and bun-as-runtime (Playwright + discord.js voice edge cases). Confidence: HIGH |
| discord.js | `^14.25.1` (v14 line) | Discord Gateway bot (alerts, reactions, relay) | The standard: `GatewayIntentBits` + `Partials` + `EmbedBuilder` cover all 10 routing channels, bookmark reactions, and `#announcements` gateway relay. v14 is the stable documented line (Context7: `/websites/discord_js_packages_discord_js_14_25_1`, High reputation, 12k snippets). Do NOT use discord.js v13 (pre-`EmbedBuilder`, different intent enums) or raw `discord-api-types` + raw WebSocket (reinventing sharding/reconnect). Confidence: HIGH |
| Neon (free Postgres) + `@neondatabase/serverless` | Neon serverless HTTP driver `1.x` | Hot DB: opportunities, agent_telemetry, machine_events, task_scratchpad, tombstone_ledger, taste_rules, discord_inbox | Neon free tier (1 GB storage, scale-to-zero after ~5 min idle). Driver speaks Postgres wire via HTTP; no extra infra. Row access goes through the `@zod/neon-db` PocketBase-compatible client facade (getFullList/getList/getFirstListItem/create/update/getOne/delete) + `packages/neon-db/migrations/001_collections.sql`. |
| Playwright Chromium (`playwright-core` + system chromium) | `^1.55–1.63` line (Context7 shows up to v1.63.0); `playwright-core` + `--only-shell` / `channel: 'chromium'` | Single shared headless browser for JS-heavy portals and bio-link hops | One `chromium.launch()` shared across the scheduler, max 2–3 queued tabs, `context.route('**/*.{png,jpg,jpeg,woff2,mp4}') → abort()` (verified Context7 pattern) + media-off launch args. Install with `--only-shell`/`headless shell` to keep the ARM image small; full `playwright` package only if headed debugging is needed (never on the VM). Confidence: HIGH |
| Direct HTTP → Jina Reader + `cheerio` sanitize | `cheerio ^1.1`, `turndown ^7.2` (markdown), Jina Reader HTTP API | HTML → clean markdown, script/style/SVG/nav strip (85–90% token cut) | Fetch plain pages over direct HTTP first (no browser, no Jina quota); when the response is thin or JS-gated, call Jina Reader with `X-Engine: browser`; reserve the shared Playwright instance for the last fallback and inject it from the composition root so `@zod/sanitize` never imports `@zod/browser`. Run all fetched text through cheerio strip + length-cap before any LLM call. Crawl4AI is the self-hosted fallback if Jina throttles — do NOT run both. Confidence: MEDIUM (Jina free-tier limits shift; the sanitize pipeline itself is HIGH) |
| LLM ladder SDKs: `groq-sdk` + `openai`-compatible client | `groq-sdk` latest; `openai ^4/5` as the compat client | Tiered free inference: Groq `openai/gpt-oss-120b`, then Mistral/Z.ai/NVIDIA/OpenRouter `:free` overflow | Tier 1 uses Groq's first-party SDK (verified Context7: `Groq.RateLimitError` + `Retry-After` headers — the baton-pass reads those) and every other provider shares one OpenAI-compatible adapter with a `baseURL` override. One `LlmRouter` interface, per-model 2D bucket counters, 429→next-bucket + `Retry-After` backoff, 413→length-stitch/summarize-and-retry. No Cerebras/GitHub Models/SambaNova path. Confidence: HIGH on SDK shapes; MEDIUM on exact model IDs (rotate quarterly — pin in config, not code) |
| `kelektiv/node-cron` (NOT `node-cron`) | `kelektiv/node-cron ^4` | Poll schedulers (events 15–30m, jobs 30–60m, local 2–4h, X/LI 45–90m) | The maintained cron fork (Context7: High reputation, benchmark 89.5) with `noOverlap: true` (verified — skips a tick while the previous run is pending, critical on a small VM under scrape pileups), `timezone`, and `maxRandomDelay`/jitter support. The original `node-cron` package is effectively unmaintained — using it is the #1 scheduler pitfall. One process, one scheduler module owning all jobs; do NOT scatter `setInterval` across files. Confidence: HIGH |
| `zod` | `^4` (v4 line; Context7 shows up to v4.6.5) | Runtime validation of every external shape (ATS JSON, RSS, DB rows, LLM JSON) | TS-first inference: define once, get types free. Every portal adapter returns `Schema.parse()`'d objects so a Greenhouse schema drift fails loudly at the edge instead of poisoning dedup/fuzzy-match downstream. v4 is current; v3 (`^3.24`) acceptable if a dep conflicts. Confidence: HIGH |
| Next.js 15 + React 19 | `next@^15`, `react@^19` | Vercel dashboard: 8 pages + 8 JSON route handlers | App Router route handlers fit Vercel Hobby's 300 s limit; pages are static HTML served through clean-route rewrites, so the existing vanilla-JS dashboard behavior is preserved. There is **no SSE**: the dashboard polls the JSON endpoints. Confidence: HIGH |
| `pino` | `^10` | Structured JSON logging (agent_telemetry mirror) | Fastest Node logger (Context7 v10.1.0), child loggers per pipeline (`scout/events`, `auditor/jobs`), log levels map 1:1 to `agent_telemetry` rows. `pino-pretty` only in dev; raw JSON on VM (journald-friendly). Avoid winston (slower, heavier config). Confidence: HIGH |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `rss-parser` | `^3.13` | RSS/Atom first-pass ingestion | Only when a source actually exposes a feed; the current adapters use ATS JSON or browser-rendered listing HTML, so never assume a feed exists. |
| `turndown` | `^7.2` | HTML→Markdown after cheerio strip | Always in the sanitize pipeline (Jina output is already markdown; Playwright/cheerio output needs it). |
| `string-similarity` / `fast-levenshtein` | latest | Fuzzy duplicate merger scoring | In the dedup step (event title + date + organizer fuzzy keys). |
| `date-fns` (+ `date-fns-tz`) | `^4` | Deadline parsing, TBA 48h re-ping math, IST display | Anywhere dates cross system boundaries (scraper → Neon → Discord `<t:...>` timestamps). |
| `dotenv` + `t3-env`-style validation | `dotenv ^16`, validate with `zod` | Secrets (bot token, LLM keys) | Always; fail boot on missing required env (`env.parse()` at entrypoint). |
| `undici` fetch (built-in) | Node 22 built-in | Cookie-session X/LinkedIn polling + search-index fallback | Prefer built-in `fetch` with persistent cookie jar (`fetch-cookie` wrapper) over axios/got — fewer deps, native on 22. |
| `vitest` | `^3` | Unit tests (parsers, routing rules, dedup, 429/413 router) | From phase 1 for pure functions; Playwright-the-library is NOT the test runner here (runner = vitest, browser = shared chromium lib). |
| `tsx` | `^4` | Dev runner + production entry (`tsx` or compiled `tsc`) | Dev `tsx watch`; production either `tsc` build or `tsx` direct — decide once in phase 0 (recommend `tsc` emit for the 24/7 process so startup has no JIT-transpile tax). |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| Neon connection string (`DATABASE_URL` / `NEON_DATABASE_URL`) | Hot DB access | Required env for `@zod/neon-db` (createQueryFromEnv reads `DATABASE_URL ?? NEON_DATABASE_URL`). |
| `r.jina.ai` key (free) + `JINA_API_KEY` | Reader API tier | Free tier suffices at this poll cadence; key raises rate limits vs keyless. |
| Provider API keys (Mistral/Z.ai/NVIDIA/OpenRouter) | Tier-2 overflow auth | Any subset may be set; a missing key disables that bucket entirely. Groq is the only required LLM key. |
| Small always-on no-card VPS (Altare Always Free verified) | Bot + scheduler host | Always-on no-card Linux host for the Discord bot and scheduler; verify the provider's current free-plan page before committing. |

## Monorepo Layout

```
apps/
  bot/             discord.js gateway: router, relay, reminders, bookmark/taste handlers
  scheduler/       cron registry + poll/audit/GC/triage jobs + ops alerts
  web/             Next.js 15 dashboard (App Router) — 8 pages + 8 JSON route handlers
packages/
  browser/         shared Playwright instance + tab queue (injected, never imported by sanitize)
  config/          zod-validated env schema + parse
  dedup/           fingerprinting, precheck, fuzzy merger
  discord-router/  portal adapters (events/jobs/loot/local/social) + gateway + bookmark + taste ingest
  llm/             LlmRouter + Groq/OpenAI-compatible adapters + bucket/circuit-breaker
  logger/          pino wrapper
  neon-db/         Postgres access: PocketBase-compatible collection facade + row schemas + writers
  net-guard/       SSRF/URL guard shared by fetchers and portals
  orchestrator/    audit pipeline (rule pack → router → gates → write/tombstone)
  sanitize/        direct HTTP → Jina → injected browser; cheerio/turndown sanitize
  scheduler/       cron registry + GC + ops alerts (package @zod/scheduler-registry)
```

## Installation

```bash
# Node 22 + pnpm 10 (VPS bootstrap, once)
corepack enable && corepack prepare pnpm@10.34.7 --activate

# Workspace
pnpm install

# Neon schema (idempotent SQL)
psql "$DATABASE_URL" -f packages/neon-db/migrations/001_collections.sql

# Playwright headless shell only (small footprint)
pnpm --filter @zod/browser exec playwright-core install --with-deps --only-shell chromium

# Build + test
pnpm build
pnpm test
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| discord.js v14 | `discord.py` / raw REST | Never for this project (TS monorepo decision); raw REST only for one-off webhook posts, never the gateway bot |
| PocketBase / SQLite single-node | Neon managed Postgres | If you want zero external DB and are willing to own backups, a self-hosted Postgres or PocketBase on the VPS works; the collection-style code surface is preserved by `@zod/neon-db`. |
| Jina Reader default | Crawl4AI self-hosted / Firecrawl cloud | Crawl4AI when Jina throttles persistently (self-hosted Docker on the same VM); Firecrawl never (paid, violates zero-cost) |
| kelektiv/node-cron | BullMQ + Redis / system cron | BullMQ if jobs need durable queues across restarts AND you accept running Redis on the VM; system cron if the scheduler ever splits into OS-level jobs (loses jitter/noOverlap ergonomics) |
| pnpm workspaces | npm workspaces / Turborepo / Nx | npm workspaces if pnpm's strictness fights a dep (rare); Turborepo/Nx only when build-graph caching matters (3 apps — it doesn't yet) |
| `openai`-compat clients | Per-vendor SDK for every provider | Only Groq keeps a first-party SDK (error types + `Retry-After`); the long tail shares one OpenAI-compatible adapter |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `node-cron` (original, `merencia` scope lineage) | Unmaintained; lacks `noOverlap`/jitter hardening the scheduler depends on | `kelektiv/node-cron` |
| discord.js v13 or `discord.io`/`eris` (stale forks) | Wrong intent/partials/embed APIs; v13 partials+threads model differs — all tutorial code will mismatch | `discord.js@^14` |
| Self-bot / user-token scraping for Discord relay | Against ToS, token-ban risk kills the whole alert surface | Bot Gateway `GuildMessages` intent relay into `#raw-incoming-feeds` |
| Supabase free tier as hot DB | Pauses after ~7 days of inactivity; the 24/7 poller keeps it warm, but the pause behavior is a 24/7 risk | Neon free Postgres (current) or self-hosted Postgres |
| Cloudflare Tunnel + Zero Trust Access | Signup requires a card and the wall was removed in the Vercel migration; re-introducing it is explicitly forbidden | Vercel deployment + Neon; no tunnel or Access layer |
| Full `playwright` package + headed browsers on VM | ~2x disk, needs X deps on ARM; violates the 1-shared-instance budget | `playwright-core` + `--only-shell` chromium |
| One browser per scrape / `browser.launch()` in adapters | RAM death on a small VM; orphaned Chromium processes are the #1 resource-exhaustion killer | `packages/browser` singleton + tab queue |
| Raw HTML fed to LLMs | 85–90% token waste → 413s + free-tier burn | cheerio strip + turndown + length-cap before every LLM call |
| `axios` / `got` / `request` | Redundant deps; Node 22 native `fetch` + `fetch-cookie` covers session-cookie polling | Built-in `fetch` |
| `winston` | Heavier + slower than pino; config-heavy for a telemetry-mirrored logger | `pino` |
| Prisma/Drizzle over the Neon facade | The `@zod/neon-db` collection facade already provides zod-validated row access; an ORM adds a second schema source and migration path | Raw SQL migration + `@zod/neon-db` collection facade |
| Bun as production runtime | Playwright + discord.js voice/native edges + ARM quirks; immature systemd story | Node 22 LTS (bun acceptable as a package-manager experiment only, never prod) |

## Stack Patterns by Variant

- If Jina throttles persistently, deploy Crawl4AI on the VPS and point `packages/sanitize` at `localhost:11235`; the sanitize contract (URL in → capped markdown out) is unchanged, only the fetcher swaps
- If a tier-2 LLM provider is dropped, remove its row from `packages/llm/src/ladder.ts`; the router's per-bucket counters absorb the load with no other code change
- If Neon's free CU-hour budget is exhausted, move the same SQL schema to Supabase Free or a self-hosted Postgres and swap the driver in `packages/neon-db/src/client.ts` — every service goes through that seam
- If the Vercel Hobby limits are hit, self-host `apps/web` on the VPS behind a TLS reverse proxy; it is stateless and reads only Neon
- Because compute is cattle (provider re-register) and state lives in Neon

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `discord.js@14.25.x` | Node `>=22`, `discord-api-types@^0.37` (peer) | v14 requires gateway v10; `GuildMessages`, `MessageContent` (privileged — enable in dev portal), `GuildMessageReactions` intents + `Partials.Message/Reaction/Channel` for bookmark reactions on uncached messages |
| `next@^15` | Node `>=18.18`, React `^19` | App Router route handlers; Vercel Hobby caps a handler at 300 s / 2 GB / 1 vCPU, so no long-lived SSE; pages are static HTML via rewrites |
| `playwright-core ^1.55+` | Headless-shell chromium on linux-arm64 | `install --only-shell chromium`; `launch({ channel: 'chromium' })` for full chromium only when shell lacks a codec a portal needs |
| `groq-sdk` | Node `>=18`, OpenAI-shape chat API | Catch `Groq.RateLimitError` (429) reading `Retry-After`; treat HTTP 413 as length-violation → shrink + stitch, never blind-retry |
| `kelektiv/node-cron ^4` | Node `>=18` | `schedule(expr, fn, { timezone: 'Asia/Kolkata', noOverlap: true, maxRandomDelay: ms })` — jitter per job, not global |
| `zod ^4` | TS `>=5.5` | Prefer `z.infer<>` types everywhere; `zod/v4` import path for the new API (`@zod/core` only if tree-shaking the browser bundle — not needed, dashboard is static) |
| `pino ^10` | Node `>=20` | `pino({ level: process.env.LOG_LEVEL ?? 'info' })` + per-package child loggers; no worker-thread transports on ARM (sync file or stdout only) |

## Sources

- Context7 `/websites/discord_js_packages_discord_js_14_25_1` (High, 12k snippets) — v14 API surface, intents/embeds — HIGH
- Context7 `/microsoft/playwright` (High, 8.9k snippets; versions to v1.63.0) — shared-instance launch, `context.route` abort pattern — HIGH
- Context7 `/groq/groq-typescript` — `RateLimitError` + `Retry-After` + backoff batch pattern — HIGH
- Context7 `/node-cron/node-cron` + `/kelektiv/node-cron` (High, benchmark ~90) — `noOverlap`, jitter/`maxRandomDelay`, scheduler semantics — HIGH
- Context7 `/colinhacks/zod` (versions to v4.6.5) — v4 line currency — HIGH
- Context7 `/pinojs/pino` (versions v8/v10) — v10 currency — HIGH
- PROJECT.md constraints (zero-cost, 2–3 tabs, poll cadences) — HIGH (project-authoritative, not independently verified against vendor free-tier pages; re-verify Groq + Jina limits at build time)

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Three deployables share one Neon Postgres store and no local state:

```
Discord Gateway ←→ Bot (VPS) ──┐
                                ├──→ Neon Postgres (opportunities, telemetry,
Scheduler (VPS, Chromium) ──────┘     machine_events, scratchpad, tombstones,
                                      taste_rules, discord_inbox)
Dashboard (Vercel, Next.js) ────┘
```

- **Bot**: gateway connection, audited-row router (polls `status='audited'` every 60 s), announcement relay, deadline reminders, bookmark reactions, DM taste-rule ingestion.
- **Scheduler**: owns every cron job (portal polls, jobs/loot/local/social, audit drain, Discord inbox triage, midnight GC, headless LLM bucket timers). It talks to Discord over REST only — never opens a gateway.
- **Dashboard**: 8 read-only pages + 8 JSON route handlers on Vercel; polling only, no SSE. It reads Neon and never writes.
- **Handshake**: bot captures announcements into `discord_inbox`; scheduler triages them; bot posts the result. If either process is down, the other keeps working and the backlog drains on return.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->

<!-- Memory: never reintroduce the Cloudflare Tunnel + Zero Trust Access wall.
     Current hosting topology: Vercel (Next.js dashboard pages + JSON API route
     handlers), Neon (state, Postgres), small no-card VPS (Discord bot +
     scheduler). Cloudflare Tunnel, cloudflared, and Access must not be
     reintroduced in any future change. -->
