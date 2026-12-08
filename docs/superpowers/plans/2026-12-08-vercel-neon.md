# Vercel + Next.js Dashboard + Neon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Host the Zod dashboard (8 pages + 8 JSON endpoints) on Vercel as a Next.js (App Router) app, drop the SSE in favor of polling, and replace PocketBase with Neon (Postgres) for the state layer, rewiring the bot and scheduler data access.

**Architecture:** New `apps/web` Next.js app. Pages preserve the current static page markup (served via App Router page components); shared shell/assets are copied to `public/assets/` (without `sse.js`). The 8 JSON endpoints become Next.js route handlers that reuse the existing handler logic (moved from `apps/dashboard-server/src`) with rows fetched through a new `@zod/neon-db` PocketBase-compatible client over Postgres. A SQL migration creates the 7 collection tables + indexes. Old artifacts (static dashboard, dashboard-server, PB bootstrap, SSE) are removed in a final task.

**Tech Stack:** Next.js 15 (App Router) + React 19; TypeScript strict; vitest for tests; `@neondatabase/serverless` (or `postgres`) for Neon; zod for validation.

**Spec:** `docs/superpowers/specs/2026-12-08-vercel-neon-design.md`

## Global Constraints

- Node 22+, pnpm workspaces, TypeScript strict, vitest for tests.
- dist/ is gitignored; edit source only.
- No payment method; no cloudflared/Access/tunnel (must not be reintroduced).
- Vercel Hobby limits: route handlers ≤ 300 s / 2 GB / 1 vCPU; no SSE on Vercel.
- All endpoints remain read-only GET/HEAD; unknown path → 404 `{error:'not found'}`; upstream failure → 503 `{error:'upstream unavailable'}`; invalid filter/query → 400 with `issues`.

## Review Focus

- SSE removal: no file may load `/api/stream` or `sse.js`; index/glass must poll (per-page poll intervals preserved).
- Param preservation: `/api/boards` filter params (`start_date, end_date, channel, status, prize_min, prize_max, q`), `/api/machine/events` cursor/limit/tool/status/provider/model/agent/event_type/trace_id, `/api/audit/older` `url_hash` — all still accepted and behave identically.
- Row shapes: the 7 Postgres tables must round-trip every field of the zod row schemas (JSON columns as jsonb, nullable/optional fields defaulted).
- Upstream failure: each route handler returns 503 `{error:'upstream unavailable'}` when the DB read fails.
- Old artifacts: after Phase B/C, no references to `apps/dashboard` static pages, `apps/dashboard-server`, `sse.js`, `/api/stream`, PocketBase bootstrap, `pb_data/`, or `pb_migrations/` remain in source (except historical docs/.planning).

---

### Task 1: Scaffold the Next.js app (`apps/web`)

**Files:**
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/next.config.mjs`, `apps/web/app/layout.tsx`, `apps/web/public/assets/{styles.css,icons.js,shell.js,api.js}` (copied from `apps/dashboard/assets`, **without** `sse.js`)
- Modify: `pnpm-workspace.yaml` (already covers `apps/*`), root `package.json` if needed
- Test: `pnpm --filter @zod/web build` succeeds; `apps/web/public/assets/sse.js` does not exist

**Interfaces:**
- Produces: a Next.js App Router app at `apps/web` with a root layout; static assets served under `/assets/*`; no `sse.js`.

- [x] **Step 1: Scaffold `apps/web`** — create package.json (name `@zod/web`, deps `next@^15`, `react@^19`, `react-dom@^19`; devDeps typescript `~5.9`, `@types/node`, `vitest`), tsconfig (strict, bundler moduleResolution, jsx preserve), next.config.mjs, `app/layout.tsx` with `<html><body>`.
- [x] **Step 2: Copy shared assets** — copy `styles.css`, `icons.js`, `shell.js`, `api.js` from `apps/dashboard/assets` into `apps/web/public/assets/`; do not copy `sse.js`.
- [x] **Step 3: Build** — `pnpm install` then `pnpm --filter @zod/web build`; expect exit 0.

### Task 2: Port the 8 pages to App Router pages

**Files:**
- Create: `apps/web/app/page.tsx` (route `/`), `apps/web/app/flow/page.tsx`, `apps/web/app/glass/page.tsx`, `apps/web/app/pools/page.tsx`, `apps/web/app/boards/page.tsx`, `apps/web/app/audit/page.tsx`, `apps/web/app/sources/page.tsx`, `apps/web/app/system/page.tsx`
- Modify: the 8 source HTML files (strip `sse.js` includes from `index.html` and `glass.html`; drop `window.ZodSSE` usage; pages fall back to their existing poll loops)
- Test: each route returns 200 and contains the page's expected root element/id (e.g. `#sidebar`, page-specific container ids)

**Interfaces:**
- Consumes: `public/assets/{shell.js,api.js,icons.js,styles.css}`; `window.ZodApi` (api.js) for the JSON endpoints.

- [x] **Step 1:** For each of the 8 routes, create the matching `app/<route>/page.tsx` that renders the same body markup as the current static page (preserve ids, structure, and inline page script behavior; load `/assets/*` scripts as the static pages did).
- [x] **Step 2:** Remove `sse.js` from `index.html` and `glass.html` (no `EventSource('/api/stream')` anywhere); index keeps its 15 s poll of `overview()` + `events({limit:8})`; glass keeps its `Api.events(...)` polling.
- [x] **Step 3:** Verify with `pnpm --filter @zod/web build` and by rendering each route (e.g. `curl` against `next start` or a vitest that fetches the route HTML).

### Task 3: `@zod/neon-db` package (Neon client + SQL schema)

**Files:**
- Create: `packages/neon-db/package.json`, `packages/neon-db/src/client.ts` (PocketBase-compatible collection facade over Postgres), `packages/neon-db/migrations/001_collections.sql` (7 tables + indexes per `INDEX_NOTES`), tests.
- Modify: root `pnpm-workspace.yaml` (covers `packages/*`).
- Test: unit tests for the client (mocked Postgres) and a schema test (tables/columns/indexes match the zod row schemas).

**Interfaces:**
- Produces: `createNeonDbClient(env)` returning `{ collection(name) → { getFullList, getList, getFirstListItem, ... } }` and the row zod schemas (moved or re-exported from `packages/db-hot/src/schema.ts`).
- Consumes: Neon connection env (`DATABASE_URL` / `NEON_DATABASE_URL`).

- [x] **Step 1:** Write the SQL migration (7 tables; columns per the schema reference; indexes per `INDEX_NOTES`).
- [x] **Step 2:** Implement the client facade (getFullList, getList with filter/sort/pagination, getFirstListItem) over Postgres.
- [x] **Step 3:** Wire tests; run `pnpm --filter @zod/neon-db test`.

### Task 4: JSON route handlers on Vercel (Next.js) reading Neon

**Files:**
- Create: `apps/web/app/api/boards/route.ts`, `.../api/telemetry/route.ts`, `.../api/machine/events/route.ts`, `.../api/overview/route.ts`, `.../api/pools/route.ts`, `.../api/sources/route.ts`, `.../api/system/route.ts`, `.../api/audit/older/route.ts`
- Move (from `apps/dashboard-server/src`): `boards.ts` (filters, tabs, tombstone rows), `machine.ts`, `overview.ts`, `pools.ts`, `sources.ts`, `system.ts` handler logic (pure functions taking rows as input).
- Test: vitest for each route handler (mock the Neon client): params, filters, pagination cursor, 503 on upstream failure, 400 on invalid params.

- [x] **Step 1:** Move the pure handler modules into `apps/web/src/handlers/` (or a shared package) without behavior change.
- [x] **Step 2:** Create the 8 route handlers: parse query, fetch rows via `@zod/neon-db` client, call the moved handler logic, return JSON (same response shapes).
- [x] **Step 3:** Add tests; run the web app test suite.

### Task 5: Rewire bot + scheduler to `@zod/neon-db`

**Files:**
- Modify: all imports of `@zod/db-hot` (createPbClient, schema types, etc.) across `apps/bot`, `apps/scheduler`, `packages/*`.
- Delete: `packages/db-hot` (after migration) or turn it into a re-export shim over `@zod/neon-db`.
- Test: existing bot/scheduler tests updated to the new client; full suite green.

- [x] **Step 1:** Replace `createPbClient` usage with the Neon client (same call surface).
- [x] **Step 2:** Update imports; run full test suite.

### Task 6: Remove old artifacts and update docs/env

**Files:**
- Delete: `apps/dashboard` (static pages + sse.js), `apps/dashboard-server`, `packages/db-hot`, `pb_data/`, `pb_migrations/`, `scripts/dev-local.mjs`, `scripts/dev-dashboard-proxy.mjs`, `scripts/verify-local.mjs` (replaced by web build/test commands).
- Modify: `README.md`, `docs/local-dev.md`, `AGENTS.md`, `.env.example`, root `package.json` scripts.
- Test: no references to removed paths (grep); full test suite green.

- [x] **Step 1:** Delete old artifacts.
- [x] **Step 2:** Update docs and env example; final grep sweep.
