# Zod Dashboard — Orca-Style React Rebuild

Date: 2026-12-10
Status: approved 2026-12-10 (builder-checked; live-pill functional model approved)

## Intent and why

Restyle the Zod web dashboard (`apps/web`) to look like Orca
(https://github.com/stablyai/orca, https://orca.dev): a dark, dense,
neutral agent-IDE interface. The user picked the fullest option:
rebuild the UI in React/Tailwind/shadcn style instead of only
recolouring the existing vanilla pages.

Success = all 8 dashboard pages render in the Orca visual language
with the same data, polls, filters, drawers, and deep links as today,
served from Next.js App Router with no dependence on the old static
HTML files.

## Current state (verified 2026-12-10)

- 8 static pages in `apps/web/public/`: `index` (Overview), `flow`,
  `glass`, `pools`, `boards`, `audit`, `sources`, `system`.
- One shared light-pastel design system: `public/assets/styles.css`
  (2,517 lines), shell in `assets/shell.js` (sidebar nav, topbar,
  live pill, staleness banner, formatters, `eventRow`, `poll()`),
  icons in `assets/icons.js`, client in `assets/api.js`.
- `apps/web/next.config.mjs` rewrites clean routes (`/`, `/flow`, ...)
  to the `.html` files; `app/layout.tsx` is a bare shell; pages are
  not React.
- Data comes only from JSON routes under `app/api/*`, backed by
  `apps/web/src/handlers/*`. Handlers already export typed responses
  (`OverviewResponse`, `MachineEventsResponse`, `PoolsResponse`,
  `BoardsResponse`, `SourcesResponse`, `SystemResponse`, tombstone
  types). Tests: `apps/web/src/route-handlers.test.ts`.
- Poll cadences today: overview 15s, flow 10s, pools 10s (+1s local
  countdown ticks), boards 30s, audit 15s, sources 30s, system 5s.
  Glass loads cursor-paginated events, pauses/resumes, ticks elapsed
  labels at 1s; it does not auto-refetch on an interval.
- No Tailwind, lucide, or radix anywhere in the workspace.
  `apps/web` has Next 15.5, React 19.3, TS ~5.9, vitest 3.

## Orca reference (verified from orca.dev and Orca `main.css`)

- Neutral shadcn token system, dark-first. Dark tokens include:
  `--background: #0a0a0a`, `--card: #171717`, `--sidebar: #171717`,
  lifted worktree sidebar `#2a2a2a`, `--border: rgb(255 255 255 / 0.07)`,
  `--muted-foreground: #acacac`, `--primary: #e5e5e5` on `#171717`.
- `--radius: 0.625rem`; Geist sans + system mono stack.
- App-rail frame: 36px header, sidebar shares the shell colour, the
  workspace panel floats on it as a rounded card with a 6px inset,
  pane cards at 6px gutters, 32px tab rows, 26px pill tabs.
- Dense 11–13px type, flat cards (1px borders, no drop shadows, no
  pastel tints). Colour is reserved for agent status: working
  (yellow), needs-you/question (orange), done/review (green).
- Tailwind v4 (`@import "tailwindcss"`, `@theme inline` token mapping)
  with shadcn `new-york` components.

## Goals

1. Rebuild all 8 pages as React (App Router) in the Orca visual
   language: dark neutral tokens, Geist, dense type, flat pane cards,
   pill tabs, status-bar footer.
2. Preserve behaviour exactly: same API endpoints and query params,
   same poll intervals, same filters/tabs/drawers/deep links
   (`?trace=` on Glass), same empty/loading/error states.
   Source-of-truth hierarchy: where any summary bullet below
   conflicts with the vanilla pages or handler response shapes, the
   vanilla behaviour and handler types govern. (Builder-check
   corrections applied: Boards has a tombstone-only drawer, not a
   general row-details drawer; Sources has no "fetch mode" field;
   Pools shows cooldown countdown + last call, no reset time.)
3. Keep the API layer untouched: no changes to `app/api/*`,
   `src/handlers/*`, `src/lib/db.ts`, or their tests.
4. Delete the vanilla implementation (`public/*.html`,
   `public/assets/*`, rewrites) once parity is reached, so there is
   one dashboard, not two.
5. `pnpm --filter @zod/web build` and the web vitest suite pass.

## Non-goals / anti-goals

- No Orca features (worktrees, terminals, chat, plugins). Visual
  language only.
- No API, schema, or poll-interval changes. (The live-pill state
  reporting is functionalised per the shell section — the one
  approved behaviour change.) No SSE: the dashboard stays
  polling-only per project architecture.
- No light-theme toggle in v1 (tokens for light exist in Orca; Zod
  ships dark only via `class="dark"` on `<html>`).
- No auth, no writes. Dashboard remains read-only.
- Anti-goal: a theme that only recolours the old layout, or a shell
  that drops any current page/filter/drawer. Parity with the vanilla
  pages is the bar.
- Anti-goal: importing Orca's Electron app code. Tokens/components
  are written fresh in shadcn style in this repo.

## Constraints

- Next.js 15 + React 19 App Router (already pinned); Node >= 22.
- Vercel Hobby hosting for `apps/web`; client-side polling only.
- Zero-cost: all new dependencies are OSS npm packages.
- Monorepo: pnpm workspaces; install at repo root.
- Dates/times must stay Asia/Kolkata (IST) as today; use explicit
  time-zone formatting to avoid hydration mismatch.

## Approaches considered

- **A. CSS-only reskin of the vanilla pages.** Rejected: user chose
  the full rebuild; also leaves the dated shell/layout in place.
- **B. Reskin + restructure the vanilla shell.** Rejected for the
  same reason; C subsumes B's layout work in React.
- **C. Full React rebuild (picked).** App Router pages + Tailwind v4
  + hand-ported shadcn-style components + lucide icons, mirroring
  Orca's token values and frame. Highest fidelity; moderate risk,
  contained by keeping APIs/handlers frozen and porting page logic
  one route at a time behind the same URLs.

## Design

### Stack additions (`apps/web`)

- `tailwindcss` v4 + `@tailwindcss/postcss` + `postcss.config.mjs`.
- `lucide-react` (icons; replaces `assets/icons.js` path set).
- `clsx`, `tailwind-merge`, `class-variance-authority` (shadcn utils).
- `@radix-ui/react-slot` (Button `asChild`), `@radix-ui/react-dialog`
  (Sheet for Boards/Glass drawers), `tw-animate-css` (Orca uses it).
- `geist` npm package for the Geist font family (Orca bundles Geist).
- No other runtime deps. No data-fetching library: the existing
  fetch+poll pattern is ported as-is.

### Tokens and global CSS (`app/globals.css`)

Tailwind v4 entry mirroring Orca's `main.css` structure:

- `@import "tailwindcss"`, `tw-animate-css`, `@custom-variant dark`.
- `@theme inline` mapping `--color-*` to CSS variables.
- `:root` light tokens and `.dark` tokens copied in value from
  Orca's neutral palette (see reference above), `--radius: 0.625rem`.
- Orca shell metrics: `--app-header-height: 36px`, pill/tab heights,
  6px pane gutters. Thin scrollbars in the Orca style.
- `<html class="dark">` is set in the root layout (dark-only v1).

### App shell (Orca frame)

`app/layout.tsx` renders a client shell (nav needs `usePathname`):

- **Top bar (36px):** Zod brand mark + name; horizontal pill tab
  strip with the 8 routes (26px pills, active pill highlighted) —
  doubles as mobile nav (scrollable, sidebar hidden below `lg`).
- **Left sidebar (desktop):** nav groups Main / Observability /
  Opportunities with lucide icons (same groups/labels as
  `shell.js` `NAV`), runtime footer (local runtime, read-only,
  24h ring). Sticky, full height.
- **Main pane:** floats on the shell frame (6px inset, `--radius-md`,
  `border` + `bg-card` family), with a pane header row: breadcrumb
  `Workspace / <Page>`, page description, `Local` pill, live pill,
  staleness banner slot below the header. Page title/description
  copy comes from the current `PAGE_META`.
- **Live state model (functional, not literal parity):** the shell
  owns a small live-status context (`LiveStatusProvider` +
  `useLiveStatus`) holding, per current route: `lastSuccessAt`,
  `lastFailureAt`, and an explicit paused flag. Pages report via
  the polling hook (below). Derived pill/banner state: `paused`
  when Glass pause is on; `connecting` before the first settled
  fetch; `reconnecting` (amber) after a failure with a recent
  success; `stale` (rose pill + banner "Stream stale — last update
  over 90s ago", the existing copy) when no success for >90s;
  otherwise healthy `polling` ("Auto-refresh", green/violet dot)
  for poll pages and `connected` ("Live") for Glass while unpaused.
  This replaces today's behaviour where Overview/Glass sit on
  "Connecting…" forever and `setStale` is never called; it is the
  one deliberate behaviour change in this rebuild, approved by the
  user. Poll intervals, endpoints, and pause semantics are
  unchanged.
- **Status bar (28px, bottom):** runtime • read-only • 24h event
  ring • current page mode (poll interval or manual) • last-updated
  time from the live-status context (never "—" once a page has
  succeeded). IDE-like footer in Orca's spirit.
- All page content sits in flat pane cards: 1px `border`,
  `radius-lg` (= `--radius`), no shadows, 6px-based gaps.

### Shared modules (ports of the vanilla assets)

- `lib/api.ts` — typed fetch client mirroring `assets/api.js`
  (`overview`, `events`, `pools`, `sources`, `system`, `boards`,
  `telemetry`, `auditOlder`). Throws `Error` with the API's error
  message. Response types imported **type-only** from
  `src/handlers/*` so contracts cannot drift and no server code is
  bundled.
- `lib/format.ts` — port of `shell.js` formatters: `fmtNumber`
  (en-IN), `fmtCurrency` (₹), `fmtDate/Time/DateTime` (Asia/Kolkata),
  `timeAgo`, `elapsed`, `fmtDuration`, `pillClass`→badge variants,
  `statusLabel`, `pipelineClass`, `hostOf`, stage constants. React
  escaping replaces `esc()` (no more string HTML).
- `lib/polling.ts` (`usePolling`) — port of `shell.js` `poll()`:
  interval tick, skip while hidden or a fetch is in flight, refetch
  on `visibilitychange`, cleanup on unmount. Callers pass the fetch
  fn; the hook reports settled success/failure to the live-status
  context (see shell section) and returns nothing; callers own
  page state. A `manual` variant (no interval) serves Glass, which
  reports through the same context on its load/pause actions.
- `lib/event-icons.ts` — machine-event type → lucide icon map
  (replaces `EVENT_ICONS`).
- `components/ui/*` — minimal shadcn-style primitives written for
  this repo: `button`, `badge`, `card`, `input`, `select`, `table`,
  `tabs` (link-based), `sheet` (radix dialog), `skeleton`,
  `separator`. `select` is a **native styled `<select>`** (all
  vanilla filters are native; no `@radix-ui/react-select` dep).
  `cn()` util in `lib/utils.ts`.
- `components/shell/*` — `AppShell`, `SidebarNav`, `TopTabs`,
  `LivePill`, `StatusBar`, `PageHeader`, `StatStrip`, `StateViews`
  (loading/empty/error matching today's copy), `EventRow`.

### Pages (App Router, one client feature component per route)

Routes: `app/page.tsx` (`/`), `app/flow`, `app/glass`, `app/pools`,
`app/boards`, `app/audit`, `app/sources`, `app/system` — each a thin
server page rendering a `"use client"` component in
`components/pages/<route>.tsx`. Behaviour per page:

- **Overview (`/`)** — 5-stat strip (active agents, tool calls 24h,
  in-flight, delivered today, baton passes), Pipeline stage strip
  (5 stages linking to `/flow`), Live slots list, Recent tool calls
  (compact event rows). Poll 15s. Provider pastel tints are dropped:
  neutral avatar initials + status dot/badge (Orca style).
- **Pipeline Flow (`/flow`)** — 5-column kanban (queued → delivered)
  from the overview payload, cards link to source, stage dots kept
  as neutral status dots. Poll 10s, manual refresh button.
- **Machine Glass (`/glass`)** — agent reel, filters (tool/status/
  provider/pipeline selects populated from loaded rows), pause/
  resume, cursor-paginated feed (`Load older`), row click/Enter
  opens trace Sheet with waterfall lanes; `?trace=` deep link opens
  it on load. 1s tick only advances elapsed labels. No interval
  refetch (parity with today).
- **Pools (`/pools`)** — stat strip + provider×model bucket cards
  (calls, state badge READY/ACTIVE/cooldown/daily-cap, cooldown
  countdown ticking every 1s, last call). Poll 10s.
- **Boards (`/boards`)** — stat strip, filters (date from/to,
  channel, status, prize min/max, search), channel tabs persisted
  in `localStorage`, opportunities table. Rows are not clickable
  (parity). Tombstone rows carry a "Cold ledger" button opening
  the tombstone-only drawer (url_hash / fingerprint /
  terminal_status / source / decided_at) via `/api/audit/older`.
  Board rows stay untyped per the handler contract. Poll 30s.
- **Audit (`/audit`)** — stat strip, status/search filters,
  decisions timeline, cold-ledger lookup form (url_hash →
  tombstone result card). Poll 15s.
- **Sources (`/sources`)** — stat strip, kind/health filters,
  adapters table (fields exactly as `SourceCard`/vanilla table:
  last poll, candidates, last error). Poll 30s.
- **System (`/system`)** — stat strip, Runtime / SSE stream /
  Retention & GC metric cards, scheduler jobs table. Poll 5s.

Shared interactive details carried over: manual Refresh buttons
where present today, `aria-current` on active nav, drawer
Escape/overlay close + focus return, keyboard-activatable rows.

### Routing and cleanup

- `next.config.mjs`: remove the `rewrites()` block (App Router now
  owns `/`, `/flow`, ...). Keep `transpilePackages`.
- After all routes reach parity: delete `apps/web/public/*.html`
  and `apps/web/public/assets/{styles.css,shell.js,api.js,icons.js}`.
  (Static assets under `public/` if any are still referenced get
  checked before deletion.)
- `app/layout.tsx` replaced with the Orca shell + `globals.css`
  import; a `not-found`/root redirect is unnecessary (routes are
  concrete).

### Testing and verification

- Existing `src/route-handlers.test.ts` must pass untouched (API
  contract frozen).
- New unit tests (vitest, node env as configured): `lib/format`
  (dates IST, durations, status/pipeline mapping), `lib/api`
  query-param building/error propagation with stubbed `fetch`.
  No DOM component tests in v1 unless trivial with existing setup.
- `pnpm --filter @zod/web build` passes; TypeScript strict passes.
- Manual smoke: run the dev server, load all 8 routes, confirm
  shell renders, active tab/sidebar state correct, error states
  show cleanly when the DB is unreachable (API 503 shape unchanged),
  and each page's poll/filter/drawer interactions work. Visual
  check against orca.dev for palette/density.

## Builder's leftovers (settled during implementation)

- Overview "Live slots" is currently always empty in the vanilla
  page (no telemetry fetch feeds it). Plan keeps parity: empty
  state renders; wiring real slots is a follow-up, not this rebuild.
  (Verify in plan step 1 against `index.html` before coding.)
- Exact field-level mapping per page (e.g. Flow cards, Glass reel
  source) is confirmed against the handler response types and the
  vanilla render functions during planning, not guessed here.
- Whether `geist` package font loading works cleanly under Next 15
  in this monorepo; fallback is system sans stack with Geist named
  first (visual difference only).

## Risks

- Tailwind v4 PostCSS wiring inside the pnpm monorepo (content
  sources must include `app/` and `components/`).
- Radix Sheet focus/portal behaviour vs. the hand-rolled vanilla
  drawer (Escape, overlay, focus-return must be re-verified).
- Hydration mismatches from relative times (`timeAgo`): pages are
  client components with loading states first, so risk is low;
  keep absolute IST formatting for SSR-adjacent values.
- `localStorage` tab persistence (Boards) must guard for SSR.
