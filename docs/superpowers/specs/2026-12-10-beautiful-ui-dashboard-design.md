# Zod Dashboard — Beautiful UI Components Integration

Date: 2026-12-10
Status: approved 2026-12-10 (builder-checked; 4 user decisions folded in)

## Intent and why

The user asked to use the components from https://www.beautifului.dev/
and add them to the Zod dashboard, choosing **Approach A: curated
integration** — port the components that fit a read-only telemetry
dashboard into the existing pages, adapted to our tokens/data, and
skip the chat/write-oriented ones. (Rejected: B — all 21 components +
showcase page, since ~8 would be dead code; C — inspiration-only
restyle, since the user explicitly said "use the components".)

Success = the fitting Beautiful UI components are visibly integrated
into the shipped React dashboard (all 8 pages still working, polls/
filters/drawers unchanged in behaviour), with MIT attribution, no new
runtime dependencies, and the full test suite + build green.

## Current state (verified 2026-12-10)

- Dashboard is the React rebuild shipped to `main` at `69c6c4c`:
  Next 15 App Router, Tailwind v4, shadcn-style primitives in
  `apps/web/src/components/ui/` (button, badge, card, input, select,
  separator, sheet, skeleton, table), shell in `components/shell/`
  (AppShell, SidebarNav, PillTabs, PageHeader, LivePill, StatusBar,
  StateViews, StatStrip, EventRow), pages in `components/pages/`.
- APIs/handlers frozen; pages poll via `usePolling`; live-status
  context drives pill/banner/status bar.
- Root suite 938 tests pass; web suite 78 pass.

## Beautiful UI reference (verified 2026-12-10)

- https://www.beautifului.dev/ — "Beautiful UI for AI-native
  interfaces", 21 components, **MIT License** (Copyright © 2026
  Shane Levine; copy/modify/distribute allowed with notice included).
- Copy-paste React + Tailwind components. Their source (embedded in
  the site) depends on:
  - Internal atoms: `Button`, `EntityChip`, `Shimmer`, `StreamText`,
    `ValuePill`, and primitive `GlideMenu` (gliding-hover menu base
    for SidebarNav / RecordsTable menus).
  - Icons: `@central-icons-react/round-outlined-radius-2-stroke-2/*`
    (per-icon packages).
  - Libs: `glimm` (shimmer/glow text effect) and `liveline` (live
    sparkline charts, used by InsightCards).
  - Their own CSS tokens/classes (`bg-ink`, `text-ink-2`,
    `border-line`, `filter-status-todo`, pixel-loader keyframes…),
    not shadcn tokens. No public npm/registry endpoint found;
    source is obtained from the site's embedded component source.

## Goals

1. Port the fitting components into `apps/web/src/components/beautiful-ui/`,
   adapted to Zod data and our shadcn/Orca tokens, and integrate them
   into the existing pages/shell (no parallel duplicate UI system).
2. Preserve behaviour: same endpoints, poll intervals, filters,
   drawers, keyboard paths. Visual/interaction upgrades only, except
   the new Search palette (additive).
3. Zero new runtime dependencies: central-icons → lucide swaps;
   `glimm` shimmer → CSS; `liveline` charts → inline SVG.
4. MIT attribution in every ported file header + a NOTICE entry.
5. Full suite + build green; stubbed-API smoke of integrated pages.

## Non-goals / anti-goals

- No chat, composer, approvals, recommendations with actions, fine-tune
  inspector, selection-rewrite, agent-screen, or streaming-answer
  surfaces — the dashboard is read-only telemetry (spec: no writes).
- No showcase/gallery page; nothing ships unused.
- No API/handler/DB changes; no new data sources. Search navigates to
  existing routes only.
- Anti-goal: pasting components verbatim with their token system
  alongside ours (two design systems), or with per-icon central-icon
  packages / glimm / liveline deps added.
- Anti-goal: decorative demo data in production pages — every adopted
  component renders from real handler data (or is an empty/loading
  state).

## Constraints

- Next 15 / React 19 / Tailwind v4 / lucide-react (already pinned).
- Dark-only v1, existing Orca neutral tokens are the host system;
  Beautiful UI classes are rewritten onto them (see Adaptation).
- MIT: include copyright + permission notice in ported files.
- Zod core constraints unchanged: zero-cost deps only, polling-only,
  Vercel Hobby.

## Approaches within A (per-component verdicts)

Adopt = port component + integrate. Adapt-lite = port the pattern/
subset only. Skip = not ported (reason given).

| Component | Verdict | Integration |
|---|---|---|
| Loading State | **Adopt** | Pixel-grid loader replaces spinner in `StateViews.LoadingState` (same `{label}` API; "Drive" variant; Surfer variant skipped — needs external meme-feed asset). Elapsed timer kept. |
| Thinking | **Adapt** | Glass trace Sheet: trace events render as expandable thinking steps (icon/label/meta/expandable detail) under the existing stats header, replacing/augmenting the waterfall lanes. Fetch/token/focus behaviour unchanged. |
| Tool Chips | **Adapt-lite** | Trace Sheet header summary ("N tool calls · M messages" style cluster) + chip styling carried into `EventRow` meta where identical. No feed grouping (behaviour parity). |
| Task Rows | **Adopt** | Pools page: bucket cards → task rows (provider·model label, state pill running/cooldown/done-equivalent, meta = calls/errors, expandable details = last tool/duration/cooldown countdown). |
| Filter Table | **Adapt-lite** | Boards toolbar: status `<select>` is **replaced** by status-chip pills (All + status enum, user decision) driving the same server `status` param via `buildBoardsParams`; table renderer stays ours. Chips form a radiogroup (one tab stop, roving tabindex, arrow/Home/End + Space/Enter) in a full-width toolbar row. |
| Records Table | **Skip** | CRM selection/sorting semantics don't fit read-only Boards (rows stay unselectable, server-filtered); our `Table` suffices. Revisit only if Boards gains multi-select. |
| Diff Table | **Skip** | No proposed-edit data exists in Zod (audit = decisions, not diffs). |
| Sidebar Nav | **Adapt-lite** | Gliding-hover indicator in our `SidebarNav`; keep our links/groups/data (no chat list, no sign-out menu). Source note (builder check): `GlideMenu`'s own source is **not** embedded on the site — only imports of it are — so the glide hook is **reimplemented from observed behaviour** (user decision), not copied; no "Ported from" MIT header on that file (pattern credit in NOTICE instead). |
| Search | **Adopt (new)** | ⌘K/Ctrl+K palette in shell: live-filtered list of the 8 destinations (+ shortcuts hint), arrow/enter navigation, Esc close. Hand-rolled on Radix Dialog (no cmdk dep). |
| Insight Cards | **Adapt** | Overview right column, **replacing the dead "Live slots" panel** (user decision; supersedes the earlier parity ruling for that panel — StatStrip retained above). Paged cards derived from machine events: activity/hour, baton pressure, errors. Data rule (user decision): Overview events fetch widened to `limit=100` for derivation only (Recent panel still renders 8); sparkbars = 24 hourly buckets (IST) over those events. No deliveries series (deliveries are not machine events — no fabricated series); empty-data state when the ring is empty. |
| Flowchart | **Adapt-lite** | Flow page header: trigger→condition flowchart strip (Queued→Fetching→Auditing→Routing→Delivered with per-stage counts) above the existing kanban. Dotted canvas styling ported; kanban/cards unchanged. |
| Code Block | **Adapt-lite** | Glass trace step expanded detail renders event detail/input/output summaries as a line-numbered code block (plain text, no syntax lib); audit lookup tombstone fields likewise where tabular KV is worse. |
| Context Cards | **Skip** | Audit lookup result already has a KV/timeline treatment; source-chunk cards imply retrieved-doc data Zod doesn't have. |
| Streaming Text, Approval Card, Chat, Prompt Bar, Recommendation Card, Fine-tune Card, Selection Actions, Agent Screen | **Skip** | Chat/write/human-in-loop/agent-screen surfaces; dashboard is read-only with no such data or actions. |

Atoms: port only what adopted components need — `GlideMenu`
(SidebarNav-lite), `Shimmer` (Thinking/Loading, reimplemented with
CSS to avoid `glimm`), `ValuePill` (TaskRows/ToolChips chips, mapped
to our `Badge` where identical). `EntityChip`/`StreamText` only if a
chosen component actually renders them after adaptation; otherwise
omit. Central-icons imports are replaced with lucide equivalents
(same visual slot, 16px).

## Design

### Adaptation rules (apply to every port)

1. **Tokens:** rewrite BUI classes onto host tokens
   (`bg-ink`→`bg-foreground`, `text-ink-2`→`text-muted-foreground`,
   `border-line`→`border-border`, accent→`primary`/`ring` as fits).
   BUI-specific CSS (pixel keyframes, `filter-status-*`, shimmer)
   goes in one scoped block in `app/globals.css`.
2. **Icons:** `@central-icons-react/*` → lucide-react equivalents.
3. **Deps:** no `glimm` (CSS shimmer), no `liveline` (inline SVG
   sparkbars), no cmdk (Radix Dialog listbox), no central-icons.
4. **Attribution:** each copied/ported file starts with
   `// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).`
   plus a `THIRD-PARTY-NOTICES` entry under `apps/web/`. Exception:
   the reimplemented glide hook (`glide-menu`) is Zod-written from
   observed behaviour — it carries an inspiration credit, not a
   "Ported from" header, and NOTICE says so explicitly.
5. **APIs:** keep BUI prop shapes where they fit Zod data; otherwise
   thin adapters in the page component (data mapping lives in pages,
   BUI components stay presentational).

### Files

- Create: `apps/web/src/components/beautiful-ui/{loading-state,thinking,tool-chips,task-rows,filter-pills,glide-menu,search-palette,insight-cards,flowchart-strip,code-block}.tsx` (final list matches verdict table), `apps/web/THIRD-PARTY-NOTICES.md`.
- Modify: `app/globals.css` (scoped BUI CSS), `components/shell/StateViews.tsx` (loading), `components/shell/SidebarNav.tsx` (glide), `components/shell/AppShell.tsx` (⌘K wiring), `components/pages/{overview,flow,glass,pools,boards}.tsx` (integrations). Sources/Audit/System untouched except where CodeBlock/filter-pill patterns genuinely apply (none planned).
- Tests: pure derivations only (insight computation, search filter) as colocated vitest units; existing suites must pass untouched.

### Per-integration notes

- **LoadingState:** pixel grid + elapsed (`0.0s` ticking) inside the
  existing dashed panel; `prefers-reduced-motion` disables animation.
- **Thinking (Glass trace):** steps from trace events sorted as
  today; each step: type icon, tool name, status pill, duration;
  expanded body = CodeBlock detail. Waterfall lanes removed only if
  steps carry the same information (stats header retained) — builder
  decides from the component API, default: steps replace lanes.
- **TaskRows (Pools):** row status mapping READY→completed-ish,
  ACTIVE→running, cooldown→sequence/paused, DAILY-CAP→failed styling
  (visual only; text stays handler state labels). Countdown text
  stays vanilla `cooldown Ns` (Task 10 ruling). 1s tick retained.
- **Filter pills (Boards):** the status `<select>` is replaced by a
  full-width chip radiogroup row (All + `candidate/audited/routed/
  rejected/tombstoned/expired`); active chip drives existing
  `status` param via `buildBoardsParams`; counts only if already
  present in loaded data (no invented counts — chips without counts
  otherwise). Radiogroup semantics: `role="radiogroup"`/`radio`,
  `aria-checked`, roving tabindex (one tab stop), ←/→/Home/End move,
  Space/Enter select — preserving the Goal-2 keyboard contract the
  removed select provided.
- **Search palette:** items = 8 nav destinations with PAGE_META
  titles/descriptions; filter by substring; ↑/↓+Enter, Esc; opens
  via ⌘K/Ctrl+K and a Search button in the top bar; route change
  closes (existing reset effect). No data fetching.
- **InsightCards (Overview):** replaces the Live slots panel in the
  right column. Overview fetch change (user decision): events
  `limit` widened 8→100 for derivation; the Recent panel still
  renders the newest 8 from the same merged list (client slice, no
  extra request). Three paged insights, all machine-event-derived:
  activity (events per hour), baton pressure (`baton_to` events),
  errors (`status=error` events) — each with a 24-bucket hourly
  sparkbar (IST buckets ending at the current hour) computed by a
  pure, unit-tested derivation fn. "Delivered today" gets no
  sparkbar (deliveries are not machine events; showing event buckets
  under that number would fabricate a series). Empty ring → empty
  state, no fake chart. Existing 15s poll refreshes it.
- **Flowchart strip (Flow):** horizontal nodes with connecting line
  on dotted background; each node = stage label + live count from
  `counts`; purely presentational above the kanban.
- **CodeBlock:** line numbers, plain `<pre>` text (React-escaped),
  copy button only if trivially safe (navigator.clipboard guarded);
  used in Thinking step bodies.

### Verification

- Existing suites untouched and green (root 938 + web 78 baseline,
  plus new unit tests).
- `pnpm --filter @zod/web build` passes; 8 routes intact.
- Stubbed-API browser smoke (same approach as Task 13 of the rebuild)
  for integrated pages: loading pixel loader, pools task rows +
  countdown tick, boards chips change the `status` query param,
  ⌘K palette navigates, overview insights render from stub data,
  flow strip counts match kanban, glass trace steps expand.
  Real-Neon click-through remains the post-merge smoke (env limit,
  as before).

## Builder's leftovers (settled during planning)

- Exact BUI source extraction per component (from the site's embedded
  source) and atom dependency trimming (which atoms each port truly
  needs) — verified during planning, component by component.
  `GlideMenu` source is not embedded (builder-check finding): the
  glide hook is reimplemented from observed behaviour (user decision).
- Whether Thinking replaces or supplements waterfall lanes (default
  stated above).
- `liveline`/`glimm` replacements sized during planning (SVG/CSS
  only; if a BUI component can't work without its lib, drop that
  component to Skip with a ledger note rather than adding the dep).

## Resolved by user decision (builder check, 2026-12-10)

1. InsightCards data: widen Overview events fetch to `limit=100`
   (derivation only; Recent panel still 8); cards are event-derived
   (activity / baton pressure / errors), no deliveries series.
2. InsightCards placement: replace the dead Live slots panel;
   StatStrip retained.
3. GlideMenu: reimplement the glide hook in Zod code (pattern
   credit, no copied-source header).
4. Boards pills: replace the status `<select>` with a chip
   radiogroup driving the same server `status` param.

## Risks

- BUI CSS/token mismatch creating visual drift from the Orca shell —
  mitigated by the rewrite-onto-host-tokens rule + smoke screenshots
  at class level (no pixel diffing available).
- Ported components carrying demo-only behaviour (timers, portals,
  autoplay) that fights polling pages — each integration keeps its
  existing data flow; adapters live in pages.
- Bundle growth from ported components — mitigated by skip list and
  per-page imports only where used.
