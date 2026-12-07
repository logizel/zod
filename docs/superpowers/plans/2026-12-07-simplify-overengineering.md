# Simplify Zod Overengineering — Implementation Plan

> **For agentic workers:** Execute inline, task by task. Run the named test command after each task and keep the suite green.

**Goal:** Remove the redundant Turso cold store, collapse duplicated LLM/portal adapters, decouple the browser from `@zod/sanitize`, move maintenance out of the dashboard package, delete dead code, and fix the dashboard auth bypass and stale docs.

**Architecture:** PocketBase remains the single hot store (tombstones + taste rules included). The browser becomes an optional injected fetcher. Provider and portal differences become config tables instead of copy-pasted adapter files. The scheduler owns its own maintenance jobs.

**Tech Stack:** Node 22+, TypeScript 5.9, pnpm 10, vitest 3, PocketBase, Playwright (optional), Jina Reader.

**Global Constraints:**
- Zero monthly cost: no paid LLM providers in the default ladder.
- No Turso, no `@libsql/client`, no `infra/turso`.
- Core pipeline must run without Chromium installed.
- Do not change the audit gates, prize gate, dedup thresholds, or scheduler cadences.

## Task 1: Baseline and branch

- [x] Create `refactor/simplify-overengineering`.
- [x] Fix the time-dependent scout tests (`15 Nov 2026` → `15 Nov 2099`).
- [x] Run `pnpm exec vitest run packages/scout` and confirm green.

## Task 2: Remove the Turso cold ledger

**Files:** delete `packages/db-cold/`, `infra/turso/`, `scripts/apply-turso-schema.mjs`; update dedup, scheduler, orchestrator, discord-router, dashboard, config, package manifests, tsconfig, docs.

- [x] Replace the dedup `ColdStore` port with a PocketBase-backed `TombstoneStore`.
- [x] Make `createMergeStore` write `tombstone_ledger` to PocketBase.
- [x] Replace `createColdStore` with `createTombstoneStore(pb)` in `apps/scheduler/src/live-stores.ts`.
- [x] Remove Turso from `registry-start.ts`, `gateway.ts`, `taste-ingest.ts`, `taste-apply.ts`.
- [x] Make the dashboard “load older” lookup read PocketBase.
- [x] Remove TURSO env keys, `@libsql/client`, `db-cold` package refs, and `db:cold:apply`.
- [x] Update tests and current-facing docs.

**Verify:** `pnpm exec vitest run packages/dedup packages/scheduler packages/orchestrator packages/discord-router apps/dashboard-server packages/config`

## Task 3: Collapse the LLM adapters

**Files:** add `packages/llm/src/adapters/openai-compatible.ts`; delete the five duplicate adapters plus `github.ts`; update `router.ts`, `ladder.ts`, `config`, tests.

- [x] One `OpenAICompatibleAdapter` for Mistral/Z.ai/NVIDIA/OpenRouter.
- [x] Remove SambaNova from Tier 1, env, and router.
- [x] Remove `GITHUB_TOKEN` and `adapters/github.ts`.
- [x] Remove the `PriorityQueue` and `priority` option; callers keep working.
- [x] Update tests to the simplified ladder.

**Verify:** `pnpm exec vitest run packages/llm packages/orchestrator`

## Task 4: Decouple browser and sanitize; direct fetch first

**Files:** add `packages/net-guard`; update `packages/browser`, `packages/sanitize`, scheduler wiring, tests.

- [x] Move `validateUrl`/`isPrivateHost` to `@zod/net-guard`.
- [x] Remove the static `@zod/browser` import from sanitize; inject the browser fetcher.
- [x] Fetch order: direct HTTP → Jina (`X-Engine: browser`) → Playwright.
- [x] Update tests and machine-event tool names.

**Verify:** `pnpm exec vitest run packages/browser packages/sanitize packages/scheduler`

## Task 5: Generic portal scraper

**Files:** add `packages/discord-router/src/portals/listing.ts`; rewrite devfolio, devpost, luma, meetup, unstop.

- [x] One `scrapeListing` helper with per-portal selector config.
- [x] Keep the existing exported `list()` signatures and test behavior.

**Verify:** `pnpm exec vitest run packages/discord-router/src/portals`

## Task 6: Move GC and alerts to the scheduler

**Files:** move `apps/dashboard-server/src/gc.ts` + `alerts.ts` and their tests to `packages/scheduler/src/`; update exports.

- [x] Scheduler imports `@zod/scheduler-registry/gc` and `/alerts`.
- [x] Dashboard no longer exports maintenance code; scheduler no longer depends on dashboard.

**Verify:** `pnpm exec vitest run packages/scheduler apps/dashboard-server`

## Task 7: Dead code, auth, docs

- [x] Delete `computeBufferHoldMiB`, `gateway-entry.ts`, and `GITHUB_TOKEN`.
- [x] Extract `authorizeApi` into `auth.ts`; fail closed for non-loopback requests without `cf-ray`; add tests.
- [x] Update `README.md`, `docs/local-dev.md`, `infra/oracle/runbook.md`, `infra/cloudflared/config.yml`, `.planning/STACK.md`, `.env.example`.
- [x] Remove Cloudflare Pages from the deployment story.

**Verify:** `pnpm exec vitest run apps/dashboard-server packages/config`

## Task 8: Whole-suite verification

- [x] `pnpm exec vitest run`
- [x] `pnpm build`
- [x] Review the diff for accidental behavior changes.
