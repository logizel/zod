# Vercel + Next.js dashboard, Neon state — Design

> **Status:** proposed, approved by the human partner ("finish b and c")
> **Scope:** Phase B (Vercel + Next.js dashboard, SSE drop) + Phase C (PocketBase → Neon Postgres migration, bot/scheduler data access rewiring)

## Intent

Move the Zod dashboard (8 static pages + JSON endpoints) off the loopback
PocketBase-backed dashboard-server (and its Cloudflare/Access wiring, already
removed) onto a Next.js app hosted on Vercel (Hobby, no card), with the
state layer on Neon (free Postgres, no card). The `/api/stream` SSE is
dropped; the frontend switches to polling.

## Goals / Non-goals / Constraints

Goals:
- 8 routes preserved: `/`, `/flow`, `/glass`, `/pools`, `/boards`, `/audit`, `/sources`, `/system`.
- 8 JSON endpoints preserved (same paths, params, filters, pagination, and response shapes):
  `/api/boards`, `/api/telemetry`, `/api/machine/events`, `/api/overview`, `/api/pools`, `/api/sources`, `/api/system`, `/api/audit/older`.
- SSE (`/api/stream`, `apps/dashboard/assets/sse.js`) removed; index and glass pages switch to polling.
- PocketBase hot collections (`opportunities`, `agent_telemetry`, `machine_events`, `task_scratchpad`, `tombstone_ledger`, `taste_rules`, `discord_inbox`) become Postgres tables with the same row shapes; bot and scheduler keep working via a PocketBase-compatible data client over Postgres.
- No payment method anywhere; no cloudflared/Access/tunnel reintroduction (memory note already in AGENTS.md).

Non-goals:
- No auth wall on the new dashboard (the Access wall is gone by decision).
- No realtime subscriptions (Neon has none needed; polling replaces SSE).

Constraints:
- Node 22+, pnpm workspaces, TypeScript strict, vitest for tests.
- Vercel Hobby: route handlers capped at 300 s / 2 GB / 1 vCPU; no SSE.
- Neon free: Postgres (1 GB storage, scale-to-zero after ~5 min idle).
- dist/ is gitignored; edit source only.

## Decisions (my calls)

D1. New app `apps/web` (package name `@zod/web`), Next.js 15 (App Router) + React 19.

D2. Pages: each of the 8 routes becomes an App Router page (`app/<route>/page.tsx`) that renders the same body markup as the current static HTML (the page content is preserved; shared shell/assets are loaded from `public/assets/`). `sse.js` is removed from index and glass; those two pages switch to their existing poll loops (`UI.poll`), so no SSE client is loaded.

D3. JSON endpoints become Next.js route handlers at the same paths (`app/api/<name>/route.ts`). The pure handler logic (filter parsing, DTO mapping, board/tab building, overview/pools/sources/system assembly) is reused from the current `apps/dashboard-server/src` modules (moved into the new app or a shared package) — they take rows as input, so only the data access (PocketBase → Postgres) changes.

D4. New data-access package `@zod/neon-db` (replaces `@zod/db-hot` client usage): implements the PocketBase-compatible surface the bot, scheduler, and dashboard route handlers use (`collection(name).getFullList/getList/getFirstListItem`, plus schema zod row types), over Postgres via the Neon serverless driver (`@neondatabase/serverless`) or `postgres` (Node TCP) — choice recorded in the plan. A SQL migration file creates the 7 tables + indexes (from `INDEX_NOTES`).

D5. Removal of old artifacts (in a later task, once the new stack is verified): `apps/dashboard` static pages, `apps/dashboard-server`, `apps/dashboard/assets/sse.js`, PB bootstrap (`packages/db-hot/scripts/bootstrap-pb.ts`, `pb_data/`, `pb_migrations/`), and the SSE hub.

## Open items (to be settled in the plan)

- Which Neon driver (serverless HTTP vs `postgres`/`pg` over TCP) for the route handlers and bot/scheduler processes.
- Exact file layout for the moved handler logic and the Neon client.
