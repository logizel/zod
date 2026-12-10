# Zod Dashboard Orca-Style React Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Zod dashboard (`apps/web`) as a dark, Orca-style React app (Tailwind v4 + shadcn-style primitives + lucide) with all 8 pages behaviour-identical to the current vanilla pages, then delete the vanilla implementation.

**Architecture:** Next.js App Router owns the 8 routes; thin server pages render one client feature component each under `src/components/pages/`. Data stays behind the frozen JSON routes in `app/api/*`: a typed client in `src/lib/api.ts` (types imported type-only from `src/handlers/*`) feeds components through a `usePolling` hook ported from `shell.js`, which also reports success/failure into a shell live-status context driving the pill, banner, and status bar. The Orca frame (36px header, sidebar, pill tabs, flat pane cards, status bar) lives in `src/components/shell/`; presentational primitives live in `src/components/ui/`.

**Tech Stack:** Next 15.5, React 19.3, TypeScript ~5.9, Tailwind CSS v4 (`@tailwindcss/postcss`), lucide-react, clsx, tailwind-merge, class-variance-authority, `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `tw-animate-css`, `geist`. Vitest 3 (node env, `src/**/*.test.ts`).

**Spec:** `docs/superpowers/specs/2026-12-10-orca-react-dashboard-design.md`

## Global Constraints

- Dark only in v1: `<html class="dark">`; light tokens may exist in CSS but no toggle.
- Orca dark tokens (exact): `--background: #0a0a0a`, `--card: #171717`, `--sidebar: #171717`, lifted sidebar `#2a2a2a`, `--border: rgb(255 255 255 / 0.07)`, `--muted-foreground: #acacac`, `--primary: #e5e5e5` with `--primary-foreground: #171717`, `--radius: 0.625rem`, header 36px, pill tabs 26px, pane inset/gutter 6px.
- No changes to `apps/web/app/api/*`, `apps/web/src/handlers/*`, `apps/web/src/lib/db.ts`, or `src/route-handlers.test.ts`.
- Poll intervals (exact, from vanilla): overview 15s, flow 10s, pools 10s, boards 30s, audit 15s, sources 30s, system 5s; Glass manual/cursor only; 1s local ticks only where noted (pools countdown, elapsed labels).
- All dates/times formatted `Asia/Kolkata`, numbers `en-IN`, currency `₹` + en-IN integer.
- Filters use native styled `<select>`; no `@radix-ui/react-select`. No data-fetching library. No new deps beyond Tech Stack.
- Response types imported **type-only** from `src/handlers/*`; no server code in client bundles.
- Source of truth: vanilla page behaviour + handler types govern over any paraphrase anywhere in spec/plan.
- Overview slots and Glass reel are dead render paths today (`slots` never populated): preserve the empty states, do not wire telemetry into them.
- Boards rows stay `Record<string, unknown>`; drawer is tombstone-only from the "Cold ledger" button. No clickable-row details drawer.
- Path alias `@/*` → `apps/web/src/*` (added in Task 1). Tests colocated `src/**/*.test.ts` (existing vitest include).
- Every task ends with a commit (messages shown). Run commands from repo root unless stated.

## Review Focus

- **DB down / API 503 on any page:** page shows its error state (today's copy), pill goes `reconnecting` then `stale` after 90s without success, banner appears; no crash, no infinite spinner. Pinned in Task 4 (pure `deriveLiveState` tests) + Task 13 smoke.
- **Empty datasets** (no events, slots, pools, boards, sources, jobs): correct empty-state copy per page, no `undefined`/`NaN` rendered. Pinned in Tasks 7–8 component states + Task 13 smoke.
- **Glass cursor merge:** overlapping pages must dedupe by `id`, stay newest-first, cap at 300 live-prepended rows; pause must count new arrivals without rendering them. Pinned by pure-function tests in Task 9.
- **Boards/Audit filter params:** query objects must match `BoardsFilterSchema`/`MachineEventsQuerySchema` field names exactly (a mismatch = HTTP 400 from the frozen API); `localStorage` tab read must be SSR-safe. Pinned by param-builder tests in Tasks 9/11.
- **IST formatting across midnight/DST-free zone:** `fmtDateTime`/`fmtTime` render Kolkata wall-clock regardless of viewer TZ; relative times must not flip sign. Pinned by tests in Task 2.

## File Structure

- Create: `apps/web/postcss.config.mjs`, `apps/web/app/globals.css`, `apps/web/src/lib/{format,api,polling}.ts(x)`, `apps/web/src/lib/utils.ts`, `apps/web/src/components/ui/{button,badge,card,input,select,table,skeleton,separator,sheet}.tsx`, `apps/web/src/components/shell/{AppShell,SidebarNav,PillTabs,PageHeader,LivePill,StatusBar,StateViews,EventRow,StatStrip}.tsx`, `apps/web/src/components/pages/{overview,flow,glass,pools,sources,boards,audit,system}.tsx`, `apps/web/app/{page,flow/page,glass/page,pools/page,sources/page,boards/page,audit/page,system/page}.tsx`.
- Modify: `apps/web/package.json` (deps), `pnpm-lock.yaml` (install), `apps/web/tsconfig.json` (alias), `apps/web/app/layout.tsx` (shell), `apps/web/next.config.mjs` (Task 13 only).
- Delete (Task 13 only): `apps/web/public/*.html`, `apps/web/public/assets/{styles.css,shell.js,api.js,icons.js}`.

---

### Task 1: Dependencies, Tailwind v4 wiring, Geist, tokens, alias

**Files:**
- Modify: `apps/web/package.json`, `apps/web/tsconfig.json`
- Create: `apps/web/postcss.config.mjs`, `apps/web/app/globals.css`, `apps/web/src/lib/utils.ts`
- Modify: `apps/web/app/layout.tsx` (import globals + `class="dark"` + Geist variable on `<html>`; body still renders `{children}` bare until Task 6)

**Interfaces:**
- Produces: `cn(...inputs: ClassValue[]): string` in `src/lib/utils.ts`; `@/*` alias → `src/*`; Tailwind utilities usable in any `.tsx`; CSS vars `--background`, `--card`, `--sidebar`, `--border`, `--radius`, etc. on `:root`/`.dark`.

- [ ] **Step 1: Install deps at repo root**

Run: `pnpm --filter @zod/web add tailwindcss@^4 @tailwindcss/postcss@^4 postcss lucide-react clsx tailwind-merge class-variance-authority @radix-ui/react-slot @radix-ui/react-dialog tw-animate-css geist`
Expected: packages in `apps/web/package.json` + lockfile updated; no other workspace touched.

- [ ] **Step 2: Add `@/*` path alias**

In `apps/web/tsconfig.json` `compilerOptions` add `"paths": { "@/*": ["./src/*"] }` (keep existing fields).

- [ ] **Step 3: Create `postcss.config.mjs` + `app/globals.css`**

PostCSS: `{ plugins: { "@tailwindcss/postcss": {} } }`. `globals.css` per spec: `@import "tailwindcss";` + `@import "tw-animate-css";`, `@custom-variant dark (&:is(.dark *));`, `@theme inline` mapping `--color-background: var(--background)` etc. for background/foreground/card/sidebar/border/input/ring/primary/muted/accent/popover/destructive, `:root` light values and `.dark` values exactly per Global Constraints (plus `--worktree-sidebar: #2a2a2a` in dark, `--muted-foreground: #a3a3a3` light / `#acacac` dark), `--radius: 0.625rem` with sm/md/lg/xl derivations, font vars `--font-sans: var(--font-geist-sans)`, thin dark scrollbars. Body base style: `bg-background text-foreground font-sans antialiased` via `@layer base`.

- [ ] **Step 4: Create `src/lib/utils.ts`**

Standard shadcn `cn`: `twMerge(clsx(inputs))`, typed `ClassValue` from `clsx`.

- [ ] **Step 5: Wire layout minimally**

`app/layout.tsx`: import `@/app/globals.css` is wrong path — import `./globals.css`; `import { GeistSans } from "geist/font/sans"`; `<html lang="en" className={`dark ${GeistSans.variable}`}>`, body `className="min-h-screen bg-background font-sans"`. If `geist/font/sans` export differs in installed version, use the package's documented Next entry and note it in the commit body.

- [ ] **Step 6: Verify build**

Run: `pnpm --filter @zod/web build`
Expected: PASS (existing rewrites + public pages still serve; layout change must not break them).

- [ ] **Step 7: Commit**

```bash
git add apps/web/package.json pnpm-lock.yaml apps/web/tsconfig.json apps/web/postcss.config.mjs apps/web/app/globals.css apps/web/src/lib/utils.ts apps/web/app/layout.tsx
git commit -m "feat(web): add Tailwind v4, Geist, and Orca neutral tokens"
```

### Task 2: Format/lib port with tests

**Files:**
- Create: `apps/web/src/lib/format.ts`, `apps/web/src/lib/format.test.ts`

**Interfaces:**
- Produces (exact signatures): `fmtNumber(v: unknown): string`, `fmtCurrency(v: unknown): string`, `fmtDate(iso?: string|null): string`, `fmtTime(iso?: string|null): string`, `fmtDateTime(iso?: string|null): string`, `timeAgo(iso?: string|null): string`, `elapsed(iso?: string|null): string`, `fmtDuration(ms?: number|null): string`, `pillClass(status?: string|null): PillVariant`, `statusLabel(status?: string|null): string`, `pipelineClass(p?: string|null): PipelineKind`, `hostOf(url?: string|null): string`, `STAGE_META: Record<OverviewStage, {label: string; hint: string}>`, `PAGE_META` (title/description/mode per route — moved here from `shell.js`, consumed by shell in Task 6, plus `pollMs?: number` per route using the Global Constraints intervals — overview 15000, flow 10000, pools 10000, boards 30000, audit 15000, sources 30000, system 5000, glass omitted/manual — so the StatusBar (Task 6) can render `Poll 15s` vs `Manual` from pathname alone).
- Types: `PillVariant = 'ok'|'active'|'start'|'error'|'cooldown'|'skip'|'neutral'` (Task 5 Badge variants mirror these); `PipelineKind = 'events'|'jobs'|'loot'|'local'|'social'|'other'`.
- Behaviour is a port of `apps/web/public/assets/shell.js` formatting section (lines 139–309) and `PAGE_META`/`STAGES` (lines 9–119), minus `esc`. `STAGE_META` keys from `OverviewStage` (`./../handlers/overview` type-only import); labels/hints exactly as vanilla (`Queued`/`Waiting for a worker`, `Fetching`/`Fetch + sanitize`, `Auditing`/`LLM audit`, `Routing`/`Gate + channel`, `Delivered`/`Posted to Discord`).

- [ ] **Step 1: Write failing tests** in `format.test.ts` covering: `fmtNumber(1234567)` → `"12,34,567"` (en-IN grouping); `fmtCurrency(100000)` → `"₹1,00,000"`; `fmtCurrency(null)` → `"—"`; `fmtTime("2026-12-10T00:00:00.000Z")` → `"05:30:00"` (IST); `fmtDuration(900)` → `"900 ms"`, `fmtDuration(1500)` → `"1.5 s"`, `fmtDuration(65000)` → `"1m 5s"`; `timeAgo` of a fixed recent ISO with mocked `Date.now` → `"5m ago"`; `elapsed` → `"2:05"` form; `pillClass("60s-cooldown")` → `"cooldown"`, `pillClass("daily-cap")` → `"error"`, `pillClass(undefined)` → `"neutral"`; `statusLabel("daily-cap")` → `"daily cap"`; `pipelineClass("loot")` → `"loot"`, `pipelineClass("nope")` → `"other"`; `hostOf("https://www.example.com/x")` → `"example.com"`, `hostOf("not a url")` → `""`; invalid date inputs → `"—"`.

- [ ] **Step 2: Run to verify failure**

Run: `pnpm --filter @zod/web exec vitest run src/lib/format.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/format.ts`** as a straight port (Intl formatters with `timeZone: "Asia/Kolkata"`, same aliases/labels/maps as `shell.js`).

- [ ] **Step 4: Run to pass + full suite**

Run: `pnpm --filter @zod/web exec vitest run src/lib/format.test.ts src/route-handlers.test.ts`
Expected: PASS (handler tests untouched).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/format.ts apps/web/src/lib/format.test.ts
git commit -m "feat(web): port dashboard formatting helpers to typed lib"
```

### Task 3: Typed API client with tests

**Files:**
- Create: `apps/web/src/lib/api.ts`, `apps/web/src/lib/api.test.ts`

**Interfaces:**
- Produces: `export const ZodApi = { overview(), events(params?), pools(), sources(), system(), boards(params?), telemetry(), auditOlder(urlHash) }` with return types `OverviewResponse`, `MachineEventsResponse`, `PoolsResponse`, `SourcesResponse`, `SystemResponse`, `BoardsResponse` imported type-only from `@/handlers/<mod>`; `TelemetryResponse = { ts: number; rows: Array<{id: string; created: string; slot: string; provider: string; model: string; step: string; url: string; status: string; duration_ms: number|null; detail: string}> }` defined locally (handler exports no response type; shape from `handlers/telemetry.ts` row mapping); `auditOlder` returns the handler's exact JSON (read `handleAuditOlder` return in `src/handlers/boards.ts` and type it locally as `{ tombstone: Tombstone | null }` plus any `ts` field it actually sends — do not invent fields).
- `EventsParams` fields exactly the query keys in `MachineEventsQuerySchema` (`src/handlers/machine.ts:14`): read the schema and mirror names/types (`limit`, `cursor`, `trace_id`, `tool`, `status`, `provider`, `pipeline`, …only what schema declares). `BoardsParams` likewise from `BoardsFilterSchema` (`src/handlers/boards.ts:17`): read and mirror (date_from/date_to/channel/status/prize_min/prize_max/q-style names as declared — confirm against vanilla `buildParams` in `boards.html` first; schema wins on conflict).
- Internal `get(path, params?)`: builds `URLSearchParams`, skips `undefined`/`null`/`""`, fetches with `Accept: application/json`, on non-OK throws `Error(body.error ?? \`HTTP ${status}\`)` (parse JSON body defensively), on OK returns parsed JSON. Port is behaviour-identical to `public/assets/api.js` (read it first).

- [ ] **Step 1: Read** `public/assets/api.js`, `MachineEventsQuerySchema`, `BoardsFilterSchema`, `handleAuditOlder` return; note exact param names in the test file.

- [ ] **Step 2: Write failing tests** (`api.test.ts`, stub `globalThis.fetch`): `overview()` calls `/api/overview` no query; `events({limit: 8, tool: ""})` → `/api/machine/events?limit=8` (empty skipped); `events({trace_id: "t1", limit: 200})` retains both; `boards({status: "routed"})` uses schema field name verbatim; non-OK `{error: "upstream unavailable"}` → rejects with that message; OK JSON passthrough.

- [ ] **Step 3: Run to verify failure** (same vitest command pattern as Task 2). Expected: FAIL module not found.

- [ ] **Step 4: Implement `src/lib/api.ts`.**

- [ ] **Step 5: Run tests + build.** Expected: PASS both.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/lib/api.ts apps/web/src/lib/api.test.ts
git commit -m "feat(web): add typed dashboard API client"
```

### Task 4: Polling hook + live-status context (pure derivation tested)

**Files:**
- Create: `apps/web/src/lib/polling.tsx`

**Interfaces:**
- Produces: `LiveStatusProvider({children})`; `useLiveStatus(): { reportSuccess(): void; reportFailure(): void; setPaused(p: boolean): void; reset(): void }` (reset on route change — shell calls it from pathname effect); `deriveLiveState(snap: {lastSuccessAt: number|null; lastFailureAt: number|null; paused: boolean; mode: "poll"|"stream"}, nowMs: number): LiveState` where `LiveState = "connecting"|"polling"|"connected"|"reconnecting"|"stale"|"paused"` (pure, exported for tests); `usePolling(fetchFn: () => Promise<void>, intervalMs: number, opts?: {enabled?: boolean}): void` — runs immediately, skips ticks while `document.hidden` or a fetch is in flight, refetches on `visibilitychange`, cleans up on unmount, calls `reportSuccess`/`reportFailure` around `fetchFn`; `useManualReport(): {reportSuccess, reportFailure}` re-export for Glass (Task 9) via `useLiveStatus`.
- Derivation rules (exact): `paused` if snap.paused; else `connecting` if `lastSuccessAt===null && lastFailureAt===null`; else `stale` if `nowMs - (lastSuccessAt ?? 0) > 90_000` (including never-succeeded with failure older than 90s); else `reconnecting` if `lastFailureAt!==null && lastFailureAt > (lastSuccessAt ?? 0)`; else healthy: `mode==="stream" ? "connected" : "polling"`.

- [ ] **Step 1: Write failing tests** for `deriveLiveState` only (node env): never-settled → `connecting`; success 5s ago poll → `polling`, stream → `connected`; paused overrides everything; failure after success 10s ago → `reconnecting`; success 91s ago → `stale`; failure-only 91s ago → `stale`; success 89s ago → healthy.

- [ ] **Step 2: Run to verify failure.** Expected: FAIL module not found.

- [ ] **Step 3: Implement** provider (state `{lastSuccessAt,lastFailureAt,paused}` + `reset`), `deriveLiveState`, `usePolling` (busy ref, interval, visibility listener — port `shell.js` `poll()` lines 498–521 semantics).

- [ ] **Step 4: Run tests** (`deriveLiveState` suite) + `pnpm --filter @zod/web build`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/polling.tsx
git commit -m "feat(web): add polling hook and live-status context"
```
(Include the test file if kept separate; colocate derivation tests as `src/lib/polling.test.ts` importing only the pure fn — file must not pull JSX runtime issues in node env; if it does, split `deriveLiveState` into `src/lib/live-state.ts` and import from both.)

### Task 5: UI primitives (shadcn-style, fresh)

**Files:**
- Create: `apps/web/src/components/ui/{button,badge,card,input,select,table,skeleton,separator,sheet}.tsx`

**Interfaces:**
- `Button`: variants `default|secondary|ghost|outline|destructive`, sizes `default|sm|icon`, `asChild` via `@radix-ui/react-slot`. `Badge`: variants `default|secondary|outline|destructive` + a `status` variant map keyed by `PillVariant` from Task 2 (`ok/active→green-tinted`, `start→sky`, `error→red`, `cooldown→amber`, `skip/neutral→muted`) implemented as `badgeStatusVariant(pill: PillVariant)` helper in `badge.tsx`.
- `Card/CardHeader/CardTitle/CardDescription/CardContent`; `Input`; `NativeSelect` (native `<select>` styled with border-input bg, chevron via lucide `ChevronDown` absolutely positioned, pointer-events-none); `Table/TableHeader/TableBody/TableRow/TableHead/TableCell`; `Skeleton`; `Separator`.
- `Sheet` family from `@radix-ui/react-dialog`: `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent` (side prop `right` default, `bg-popover border` styling, overlay `bg-black/60`), `SheetHeader`, `SheetTitle`, `SheetDescription`. Escape/overlay close/focus-return come from Radix — do not hand-roll.
- All styling: Tailwind tokens from Task 1 only, no hex literals except status tints via CSS vars/opacity utilities (`bg-emerald-500/10 text-emerald-400` style). Radius from `--radius` utilities (`rounded-md` etc.).

- [ ] **Step 1: Implement each primitive** following standard shadcn `new-york` patterns (cva where variants exist), `cn()` from `@/lib/utils`. No test file (node-env vitest has no DOM); correctness gate is Step 2.

- [ ] **Step 2: Verify** `pnpm --filter @zod/web build` PASS and `pnpm --filter @zod/web exec tsc --noEmit` PASS (from `apps/web`).

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/ui
git commit -m "feat(web): add shadcn-style UI primitives"
```

### Task 6: App shell (Orca frame) + layout wiring

**Files:**
- Create: `apps/web/src/components/shell/{AppShell,SidebarNav,PillTabs,PageHeader,LivePill,StatusBar}.tsx`
- Modify: `apps/web/app/layout.tsx`

**Interfaces:**
- Consumes: `PAGE_META`, `useLiveStatus`/`LiveStatusProvider`/`deriveLiveState` (Tasks 2/4), `fmtTime` (Task 2), lucide icons.
- Produces: default shell rendered by root layout: `LiveStatusProvider > frame` with 36px top bar (brand + `PillTabs`), `SidebarNav` (desktop `lg:`+, groups Main/Observability/Opportunities with labels/hrefs/icons exactly as `shell.js` `NAV`), main pane (6px inset card) containing `PageHeader` (breadcrumb `Workspace / {title}`, description, `Local` pill, `LivePill`), staleness banner (visible when derived state is `stale`, copy `Stream stale — last update over 90s ago`), `{children}` scroll area, and `StatusBar` (28px: `Local runtime • Read-only • 24h event ring • {mode label} • Updated {fmtTime(lastSuccessAt)}` or `Updated —` before first success). Active route from `usePathname()` (exact for `/`, prefix match for others); route change calls `reset()` so the pill re-derives per page. LivePill label map: connecting→`Connecting…`, polling→`Auto-refresh`, connected→`Live`, reconnecting→`Reconnecting…`, stale→`Stream stale`, paused→`Paused`; dot colours: green (polling/connected), violet (polling alt is acceptable — pick one and keep: use green healthy, amber reconnecting/connecting, rose stale, muted paused). Pill re-derives on a 5s local tick so the 90s stale transition fires without a fetch.
- Mobile (`<lg`): sidebar hidden, `PillTabs` horizontally scrollable in top bar, page header stacks.

- [ ] **Step 1: Implement shell components.** `NAV` data ported into `SidebarNav` (icons: overview `LayoutGrid`, flow `Columns3`/`Workflow`, glass `Activity`, pools `Layers`, boards `KanbanSquare`/`SquareKanban`, audit `ShieldCheck`, sources `Globe`, system `Cpu` — pick closest lucide equivalents, 16px).

- [ ] **Step 2: Wire `app/layout.tsx`** to render `<AppShell>{children}</AppShell>` (layout stays server component; `AppShell` is the client boundary). Keep `class="dark"` + Geist from Task 1.

- [ ] **Step 3: Verify** build PASS; dev-server smoke: every existing vanilla route still reachable (rewrites still active this task) and shell wraps it without breaking the old pages' own sidebar (expected double-chrome until Task 13 — do not remove rewrites yet; visual oddity is temporary and acceptable mid-plan).

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/shell apps/web/app/layout.tsx
git commit -m "feat(web): add Orca-style app shell with live status"
```

### Task 7: Shared display components (states, stat strip, event row)

**Files:**
- Create: `apps/web/src/components/shell/{StateViews,StatStrip,EventRow}.tsx`

**Interfaces:**
- `LoadingState({label})`, `EmptyState({title, detail?, icon?: LucideIcon})`, `ErrorState({title, detail?})` — copy/visuals replace `shell.js` `emptyState/loadingState/errorState` (dashed-border neutral panel, spinner `Loader2` animate-spin).
- `StatStrip({items}: {items: Array<{icon: LucideIcon; value: string; label: string; sub?: string; note?: string}>})` — flat bordered cells, tabular-nums values, no pastel tints (icon in bordered square, `text-foreground`).
- `EventRow({event, compact?, interactive?, onOpen?}: {event: MachineEventDto; ...})` — port of `shell.js` `eventRow` markup/logic: type icon map (llm `Sparkles`, fetch `Download`, sanitize `Filter`, dedup `Shuffle`, orchestrator `Route`, discord `Send`, scheduler `Clock`, scout `Search`, scratchpad `NotebookPen`/`SquarePen`, gc `RefreshCw`, db `Database`, system/default `Activity`), time (`timeAgo`, or `fmtTime` when `absolute` — add prop), tool + step chip + agent, model mono chip, pipeline badge (muted neutral with dot per `pipelineClass` label text), `429 → {baton_to}` amber chip, detail truncated with `title`, source host link (`hostOf`, `target=_blank rel=noreferrer`, stopPropagation so row-open doesn't fire), status `Badge` via `pillClass`/`statusLabel`, duration `fmtDuration` (hidden when compact). Interactive: `role="button" tabIndex={0}`, Enter/Space handlers call `onOpen(event)`.
- `PipelineBadge({kind})` small helper in same file or `badge.tsx` — pick `EventRow.tsx` local export, reused by Boards (Task 11) via import from there.

- [ ] **Step 1: Implement** components (no logic tests; gate is build + later page smokes).

- [ ] **Step 2: Verify** `pnpm --filter @zod/web build` + `tsc --noEmit` PASS.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/shell/StateViews.tsx apps/web/src/components/shell/StatStrip.tsx apps/web/src/components/shell/EventRow.tsx
git commit -m "feat(web): add shared state, stat strip, and event row components"
```

### Task 8: Overview + Pipeline Flow pages

**Files:**
- Create: `apps/web/src/components/pages/overview.tsx`, `apps/web/src/components/pages/flow.tsx`, `apps/web/app/page.tsx`, `apps/web/app/flow/page.tsx`

**Interfaces:**
- Consumes: `ZodApi.overview()` → `OverviewResponse`, `ZodApi.events({limit: 8})` (overview recent feed only), `usePolling(fn, 15_000)` / `usePolling(fn, 10_000)`, `STAGE_META`, `StatStrip`, `EventRow`, `StateViews`.
- Overview page: stat items exactly as `index.html` renderStats (Active agents `max(stats.activeAgents, slots.length)` — slots stays `[]` parity, so effectively `stats.activeAgents`; Tool calls `stats.recentCalls`; In flight `counts.fetching+auditing+routing`; Delivered today; Baton passes). Pipeline strip: 5 stage cells from `counts` + `STAGE_META`, each an `<a href="/flow">`. Live slots panel: always the empty state (`No active slots` / `Telemetry will fill this in as workers start.`) with count pill `0` — parity, do not fetch telemetry. Recent calls: merge-by-id newest-first cap 8 (port `mergeEvents`), compact `EventRow`s; link `Open glass →` to `/glass`. Loading/error states via `StateViews` (error only replaces stats area when no data yet, matching vanilla).
- Flow page: kanban from `response.stages`/`counts` (5 columns in `OVERVIEW_STAGES` order): column header dot+label+count, cards = `OverviewCard` (title link `safeUrl(card.url)` — port: only `http:`/`https:` allowed else `#`, source chip, prize `fmtCurrency(prize_cash_inr)` when non-null, step/tool line via `card.tool`/`card.step`, `timeAgo(card.updated)`, pipeline badge). Empty column dashed placeholder. Manual Refresh button + `Updated {fmtTime(ts)}` label. Poll 10s.

- [ ] **Step 1: Read** `public/index.html` script + `public/flow.html` script fully; list every rendered field before coding.

- [ ] **Step 2: Implement** both page components + route files (`page.tsx` files are server components rendering the client component; add `"use client"` in page components as needed via the components themselves).

- [ ] **Step 3: Verify** build PASS; run dev server with `DATABASE_URL` unset/invalid → `/` and `/flow` show error states inside shell; with valid env if available → data renders, poll updates, stage cells link to `/flow`.

- [ ] **Step 4: Commit**

```bash
git add apps/web/app/page.tsx apps/web/app/flow/page.tsx apps/web/src/components/pages/overview.tsx apps/web/src/components/pages/flow.tsx
git commit -m "feat(web): rebuild overview and pipeline flow pages"
```

### Task 9: Machine Glass page

**Files:**
- Create: `apps/web/src/components/pages/glass.tsx`, `apps/web/app/glass/page.tsx`, `apps/web/src/lib/glass-merge.ts`, `apps/web/src/lib/glass-merge.test.ts`

**Interfaces:**
- Pure helpers (tested): `mergeEvents(existing: MachineEventDto[], incoming: MachineEventDto[], cap: number): MachineEventDto[]` (dedupe by `id`, newest-first by `created`, slice cap) and `countNewWhilePaused(currentIds: Set<string>, incoming): number` — or inline equivalent if simpler, but the dedupe/sort/cap logic must live in a pure tested fn.
- Page behaviour (port `glass.html`): state `events`, `cursor`, `loading`, `loadError`, `paused`, `newWhilePaused`; filters tool/status/provider/pipeline as native selects — tool & provider options accumulate from loaded rows (`knownTools`/`knownProviders` sets, sorted, `All tools`/`All providers` empty option; status/pipeline options static from today's markup — read `glass.html` selects); filter change resets cursor and reloads. `loadEvents(reset)` uses `ZodApi.events({limit: 150, ...filters, cursor?})`; older-page append merges via helper (cap: none stated for paged loads — keep all loaded rows; live prepend cap 300 via helper). Pause toggle: `setPaused` in live context, Refresh button reloads reset, `Load older` disabled without cursor. Feed summary line + live/paused pill (port `renderSummary`). Reel panel: parity empty state only (`Waiting for an active worker` …) with `0 slots` pill. Elapsed tick: 1s interval state `now` used only to re-render elapsed labels (reel is empty; keep tick only if any `[data-elapsed]`-equivalent renders — if none, drop the tick and note it).
- Trace drawer (`Sheet`): row click/Enter → `openTrace(event)`: if `trace_id`, fetch `ZodApi.events({trace_id, limit: 200})`, sort ascending, render waterfall (port `renderTrace`: stats calls/wall-time/errors, per-event bar left/width % from `duration_ms`, colour by status/type — replace hex palette with token classes: error rose, cooldown amber, else sky/violet neutral by `event_type`); no trace_id → single-event waterfall. `?trace=` search param on mount opens matching trace after first load (port vanilla 700ms timeout via effect on events). Close on Escape/overlay (Radix), focus returns to row (Radix default + `onCloseAutoFocus` if needed).

- [ ] **Step 1: Read** `public/glass.html` in full; record static select options + summary/empty copy strings.

- [ ] **Step 2: Write failing tests** for merge helper: dedupe overlapping ids keeps latest copy; order newest-first even if input shuffled; cap enforced; empty incoming returns existing order.

- [ ] **Step 3: Run to verify failure**, then implement `glass-merge.ts`, run to pass.

- [ ] **Step 4: Implement** `glass.tsx` + route. Report load success/failure and pause state to live context (`useLiveStatus`).

- [ ] **Step 5: Verify** build PASS; dev smoke: feed loads or error state shows, filters repopulate + reload, pause stops prepend & counts, Load older appends without duplicates, row opens sheet with waterfall, `?trace=<id>` deep link opens sheet, Escape closes.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/pages/glass.tsx apps/web/app/glass/page.tsx apps/web/src/lib/glass-merge.ts apps/web/src/lib/glass-merge.test.ts
git commit -m "feat(web): rebuild machine glass with trace sheet"
```

### Task 10: Pools + Sources pages

**Files:**
- Create: `apps/web/src/components/pages/pools.tsx`, `apps/web/src/components/pages/sources.tsx`, `apps/web/app/pools/page.tsx`, `apps/web/app/sources/page.tsx`

**Interfaces:**
- Pools: poll 10s `ZodApi.pools()` → `PoolsResponse`; stat strip ported from `pools.html` `renderStats`; bucket cards grid from `PoolCard` (provider/model, state badge mapped from `PoolState`: READY→ok, ACTIVE→active, `60s-COOLDOWN`→cooldown, DAILY-CAP→error via `pillClass` equivalents), metrics `callsToday/errorsToday/cooldownsToday`, `lastCallAt` via `timeAgo`, cooldown countdown: when `cooldownUntil` future, ticking `now` state (1s interval) renders remaining `m:ss`; when `dailyCapRemaining !== null` show it (port exact fields from `pools.html` renderPools — read first). Avatar: initials square, neutral (no pastel tints).
- Sources: poll 30s `ZodApi.sources()` → `SourcesResponse`; stat strip + kind filter (`SourceKind` values) + health filter (port options/logic from `sources.html` `healthOf`/`visibleSources`); table over `SourceCard`: name/label, kind badge, last status badge, `lastAt` timeAgo, candidates, durationMs `fmtDuration`, runs/failures today, error text (truncated + title), lastTarget host link. Updated label + manual refresh per vanilla.

- [ ] **Step 1: Read** `public/pools.html` + `public/sources.html` scripts; note stat-strip definitions, health derivation, exact table columns.

- [ ] **Step 2: Implement** both pages + routes.

- [ ] **Step 3: Verify** build PASS; dev smoke both routes (error state w/o DB; countdown ticks if a cooldown bucket exists, else static `ready`).

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/pages/pools.tsx apps/web/src/components/pages/sources.tsx apps/web/app/pools/page.tsx apps/web/app/sources/page.tsx
git commit -m "feat(web): rebuild pool health and sources pages"
```

### Task 11: Boards + Audit pages

**Files:**
- Create: `apps/web/src/components/pages/boards.tsx`, `apps/web/src/components/pages/audit.tsx`, `apps/web/src/lib/boards-params.ts`, `apps/web/src/lib/boards-params.test.ts`, `apps/web/app/boards/page.tsx`, `apps/web/app/audit/page.tsx`

**Interfaces:**
- Pure helper (tested): `buildBoardsParams(filters: BoardsFilters): Record<string, string>` emitting only schema-declared keys (Task 3), skipping empties; `BoardsFilters` shape mirrors vanilla filter inputs (from/to dates, channel, status, prizeMin, prizeMax, q).
- Boards: poll 30s `ZodApi.boards(params)` → `BoardsResponse` (`boards: BoardTab[]` each `{tab, window, count, rows: Record<string,unknown>[]}`); channel tabs from response `tab` names, active tab in `localStorage` key (port key name from `boards.html` `readStoredTab`/`storeTab`, guarded `typeof window` check); stat strip ported; filters toolbar (native selects/inputs, Reset + Refresh buttons, updated label); table rows ported from `opportunityCell`/`sourceCell` (title, organizer, pipeline badge, channel chip, prize `fmtCurrency`, deadline `end_date||decided_at`, status badge) with fields read defensively (`String(row.x ?? "")`); tombstone rows (`pipeline==="tombstone" || terminal_status`) show terminal-status pill + `Cold ledger` button → tombstone `Sheet` (title, url_hash/fingerprint/terminal_status/source/decided_at rows, loading/error states) via `ZodApi.auditOlder(url_hash)`. No row click.
- Audit: poll 15s; data from `ZodApi.boards({})` (port vanilla: decisions derived client-side — read `audit.html` `filtered`/`rowStatus`/`timelineItem` and port logic: kind/status filtering, timeline newest-first, tombstone flagging); stats strip; status + search filters; timeline cards; cold-ledger lookup form (input + submit → `auditOlder`, result card or not-found/error copy exactly as vanilla `renderLookup`).

- [ ] **Step 1: Read** `public/boards.html` + `public/audit.html` scripts fully; record filter field names, tab storage key, stat definitions, lookup copy, drawer fields.

- [ ] **Step 2: Write failing tests** for `buildBoardsParams`: empty filters → `{}`; prize range + status emitted under schema keys; blank strings skipped; date range passthrough.

- [ ] **Step 3: Run to verify failure**, implement helper, run to pass.

- [ ] **Step 4: Implement** both pages + routes (reuse `Sheet` tombstone drawer as a shared component inside `boards.tsx`, imported by `audit.tsx` only if shapes match — else duplicate small markup; prefer shared `TombstoneSheet` exported from `boards.tsx`).

- [ ] **Step 5: Verify** build PASS; dev smoke: tabs switch + persist across reload, filters change query (check Network tab params), tombstone drawer opens from a tombstone row if present, audit lookup with known/unknown hash.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/pages/boards.tsx apps/web/src/components/pages/audit.tsx apps/web/src/lib/boards-params.ts apps/web/src/lib/boards-params.test.ts apps/web/app/boards/page.tsx apps/web/app/audit/page.tsx
git commit -m "feat(web): rebuild boards and audit pages"
```

### Task 12: System page

**Files:**
- Create: `apps/web/src/components/pages/system.tsx`, `apps/web/app/system/page.tsx`

**Interfaces:**
- Poll 5s `ZodApi.system()` → `SystemResponse`; stat strip + cards ported from `system.html` (`Runtime`: uptime `fmtDuration(uptimeSec*1000)`, node, memory rss/heap MB; `SSE stream`: viewers/capacity, lastEventAgeMs; `Retention & GC`: events retained, latestAt, gc lastSuccess age; `Scheduler jobs` table from `SystemJob[]`: name, lastStatus badge, lastAt, duration, detail). Updated label + refresh per vanilla. Field labels exactly as vanilla `renderCards` — read it first.

- [ ] **Step 1: Read** `public/system.html` script; list metric rows per card.

- [ ] **Step 2: Implement** page + route.

- [ ] **Step 3: Verify** build PASS; dev smoke `/system` (error state w/o DB; 5s poll updates `Updated` label).

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/pages/system.tsx apps/web/app/system/page.tsx
git commit -m "feat(web): rebuild system page"
```

### Task 13: Cutover — remove rewrites + vanilla files, full verification

**Files:**
- Modify: `apps/web/next.config.mjs` (remove `rewrites()`, keep `transpilePackages`)
- Delete: `apps/web/public/*.html`, `apps/web/public/assets/styles.css`, `apps/web/public/assets/shell.js`, `apps/web/public/assets/api.js`, `apps/web/public/assets/icons.js`

**Interfaces:**
- Consumes: all routes live (Tasks 8–12). Produces: single React dashboard; no references to deleted files remain (`grep -rn "assets/styles.css\|assets/shell.js\|assets/api.js\|assets/icons.js\|/index.html" apps/web/app apps/web/src apps/web/next.config.mjs` → no hits). If any other consumer of `public/` assets exists (check `public/` listing before deleting — keep untouched non-dashboard assets if found and note them), stop and surface it instead of deleting blindly.

- [ ] **Step 1: Pre-delete audit** — `ls apps/web/public apps/web/public/assets`; grep the repo (excluding `node_modules`, `.next`) for `styles.css`, `shell.js`, `ZodUI`, `ZodApi` (the JS global), `.html` references to dashboard pages.

- [ ] **Step 2: Remove rewrites + delete files** listed above.

- [ ] **Step 3: Full test + build**

Run: `pnpm --filter @zod/web exec vitest run` (from repo root; runs route-handlers + all new lib tests)
Expected: PASS.
Run: `pnpm --filter @zod/web build`
Expected: PASS; output lists all 8 routes as App Router pages.

- [ ] **Step 4: Smoke every route** via dev server (`pnpm --filter @zod/web dev`): `/`, `/flow`, `/glass`, `/pools`, `/boards`, `/audit`, `/sources`, `/system` each render shell + content or clean error state; active pill/sidebar correct; live pill transitions connecting→healthy (or stale with DB down after 90s — simulate by leaving DB unset and waiting, or trust Task 4 unit tests + check pill shows reconnecting/stale copy); Glass `?trace=` deep link; Boards tab persistence. Record results in commit body.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web
git commit -m "feat(web): cut over to React dashboard, remove vanilla pages"
```

## Self-Review Notes (author)

- Spec coverage: tokens→T1, format/api/polling ports→T2–T4, primitives→T5, shell+functional live model→T4/T6, shared components→T7, all 8 pages→T8–T12, cleanup+verification→T13, testing→per-task + T13. Non-goals honoured: no API changes (all tasks consume only), no SSE, no light toggle, no Orca features.
- Builder-check corrections are encoded: tombstone-only drawer (T11), Sources fields as-is (T10), Pools no reset-time (T10), native select (T5), source-of-truth hierarchy (Global Constraints).
- Known parity-preserved quirks (not fixed): empty Overview slots + Glass reel (T8/T9).
