# Beautiful UI Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the fitting Beautiful UI components (MIT) into the Zod dashboard, adapted to host tokens/data, integrated into existing pages/shell with behaviour preserved and zero new dependencies.

**Architecture:** Source for each adopted component is extracted from the beautifului.dev homepage payload (embedded source strings), then adapted in `apps/web/src/components/beautiful-ui/`: BUI classes rewritten onto host tokens, central-icons swapped to lucide, `glimm`→CSS shimmer, `liveline`→inline SVG sparkbars. Pages/shell consume the ports through thin data adapters; the only fetch change is Overview events `limit` 8→100 for insight derivation (Recent panel still renders 8).

**Tech Stack:** Next 15.5, React 19.3, Tailwind v4, lucide-react, Radix Dialog (existing sheet), Vitest 3. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-10-beautiful-ui-dashboard-design.md`

## Global Constraints

- MIT attribution: every copied/ported file starts with `// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).`; the reimplemented glide hook carries an inspiration credit instead (no "Ported from" claim). `apps/web/THIRD-PARTY-NOTICES.md` records both.
- Zero new runtime deps. Forbidden additions: `@central-icons-react/*`, `glimm`, `liveline`, `cmdk`. Icons are lucide-react; shimmer is CSS; charts are inline SVG; palette listbox is hand-rolled on existing Radix Dialog.
- Host tokens win: rewrite BUI classes (`bg-ink`→`bg-foreground`, `text-ink-2`→`text-muted-foreground`, `border-line`→`border-border`, BUI accent→`primary`/`ring` as fits). BUI-specific CSS (pixel keyframes, shimmer, filter-status, flowchart dots) lives in one scoped block in `apps/web/app/globals.css`.
- No changes to `apps/web/app/api/*`, `apps/web/src/handlers/*`, `apps/web/src/lib/db.ts`, `src/route-handlers.test.ts`, or poll intervals — sole fetch exception: Overview `ZodApi.events({ limit: 100 })` for insight derivation (user decision); Recent panel still renders newest 8. Fetchers on poll pages must rethrow after catching (live-status contract from the previous build).
- Dark-only v1, existing Orca tokens; `prefers-reduced-motion` disables new animations.
- Overview: InsightCards **replace** the Live slots panel (StatStrip retained). Boards: status `<select>` **replaced** by a chip radiogroup driving the same server `status` param. Pools cooldown text stays exactly `cooldown {ceil}s` / `ready`.
- Component source extraction: download `https://www.beautifului.dev/` HTML, decode the RSC-embedded source strings (unescape `\n`, `\"`, `\u003c`/`\u003e`), slice each component from its `import` preamble through its `export default function <Name>` body end (next component's preamble). Verify extraction by typecheck/build. Export names on the site: `LoadingState`, `ThinkingState`, `ToolChips`, `TaskRows`, `FilterTable`, `SidebarNav`, `SearchList`, `Flowchart`, `InsightCards`, `CodeBlock`.
- Every task ends with a commit (messages shown). Run commands from repo root unless stated.

## Review Focus

- **⌘K palette focus/keyboard:** Esc closes and returns focus to the trigger; arrows move, Enter navigates, no focus trap leak, background not scrollable while open. Pinned in Task 3 smoke.
- **Insight sparkbars fabricating/misaligning data:** empty ring must show empty state (no zero-chart as data); IST hour buckets must align to IST (UTC 00:00 = 05:30 IST same-bucket behaviour pinned). Pinned by tests in Task 4.
- **Pools TaskRows losing countdown parity:** row detail must keep exact `cooldown {ceil}s` text and the 1s tick transition to `ready`. Pinned in Task 6 smoke (stubbed cooldown bucket).
- **Boards radiogroup replacing the select:** one tab stop (roving tabindex), arrows/Home/End/Space/Enter work, chip state and server `status` param never diverge (incl. Reset). Pinned in Task 9 smoke.
- **Glass Thinking steps losing trace information:** stats header (calls/wall/errors) and per-event detail (duration, model, status) must survive the waterfall→steps change. Pinned in Task 7 smoke.
- **MIT headers missing on any ported file:** pinned by grep check in Task 1 and re-checked in Task 10.

## File Structure

- Create: `apps/web/THIRD-PARTY-NOTICES.md`; `apps/web/src/components/beautiful-ui/{loading-state,glide-menu,search-palette,insight-cards,task-rows,thinking,tool-chips,code-block,flowchart-strip,filter-pills}.tsx`; `apps/web/src/lib/insights.ts` + `insights.test.ts`; `apps/web/src/lib/search-filter.ts` + `search-filter.test.ts` (only if palette logic needs a pure fn — Task 3 decides and uses it).
- Modify: `apps/web/app/globals.css`; `apps/web/src/components/shell/{StateViews,SidebarNav,AppShell,PillTabs}.tsx`; `apps/web/src/components/pages/{overview,pools,glass,flow,boards}.tsx`.
- Untouched: APIs, handlers, other pages (sources/audit/system), existing `components/ui/*` (consumed, not edited — except none planned).

---

### Task 1: Foundation — attribution, scoped CSS, extracted LoadingState

**Files:**
- Create: `apps/web/THIRD-PARTY-NOTICES.md`, `apps/web/src/components/beautiful-ui/loading-state.tsx`
- Modify: `apps/web/app/globals.css`, `apps/web/src/components/shell/StateViews.tsx`

**Interfaces:**
- Produces: `BeautifulLoadingState({ label?, variant? }: { label?: string; variant?: string })` in `beautiful-ui/loading-state.tsx` (upstream `LoadingState` renamed only if needed to avoid collision — import alias at call site is preferred: keep upstream export name `LoadingState`, alias on import); `StateViews.LoadingState({label})` keeps its current props/behaviour for all existing callers, now rendering the pixel loader internally.
- NOTICE file records: Beautiful UI MIT (Shane Levine, 2026) for ported files; glide hook inspiration credit (filled in Task 2 — write the BUI entry now, glide line added Task 2).

- [ ] **Step 1: Extract** the `LoadingState` source from the homepage payload (Global Constraints extraction rule); note its imports/exact class tokens/keyframe names (`pixel-on` etc.) in your report. Drop the Surfer variant (external asset) — keep Drive/Dots/Orbit code paths that don't need assets; if a variant needs an asset, omit that variant.
- [ ] **Step 2: Port** to `beautiful-ui/loading-state.tsx`: MIT header, token rewrites per Global Constraints, lucide/no-icon (pixel grid is divs), CSS-only animation. Elapsed timer behaviour preserved (0.1s tick display).
- [ ] **Step 3: Add scoped CSS** to `globals.css`: pixel keyframes + any BUI classes the port still references, under a `/* Beautiful UI (MIT) — adapted */` comment. Add `@media (prefers-reduced-motion: reduce)` guard disabling the pixel animation.
- [ ] **Step 4: Integrate** `StateViews.LoadingState` to render `BeautifulLoadingState` (aliased import) inside the existing dashed panel; keep empty/error states untouched.
- [ ] **Step 5: Verify**

Run: `grep -rn "Ported from Beautiful UI" apps/web/src/components/beautiful-ui/loading-state.tsx`
Expected: 1 hit (header). Run: `pnpm --filter @zod/web build` PASS; `pnpm --filter @zod/web exec vitest run` PASS (no regressions).

- [ ] **Step 6: Commit**

```bash
git add apps/web/THIRD-PARTY-NOTICES.md apps/web/src/components/beautiful-ui/loading-state.tsx apps/web/app/globals.css apps/web/src/components/shell/StateViews.tsx
git commit -m "feat(web): add Beautiful UI pixel loading state"
```

### Task 2: Glide hook reimplementation + SidebarNav glide

**Files:**
- Create: `apps/web/src/components/beautiful-ui/glide-menu.tsx`
- Modify: `apps/web/src/components/shell/SidebarNav.tsx`
- Modify: `apps/web/THIRD-PARTY-NOTICES.md` (glide inspiration line)

**Interfaces:**
- Produces: `GlideMenu({ activeKey, className?, children }: { activeKey?: string; className?: string; children: ReactNode })` — wraps a vertical list of `[data-glide-key]` items; renders an absolutely-positioned pill (`bg-accent`-equivalent host token, `rounded-md`) that glides (top/height transition ~180ms) to the hovered item, rests on the `activeKey` item when not hovering, hides when neither. Children must render items with `data-glide-key={item.key}`. Header comment: `// Glide hover indicator reimplemented for Zod, inspired by Beautiful UI's GlideMenu (MIT, Shane Levine). Not copied source.` — no "Ported from" claim.
- Consumes: existing `NAV_GROUPS`/`NAV_ITEMS`/`isNavItemActive` in `SidebarNav.tsx` (unchanged exports/behaviour).

- [ ] **Step 1: Implement `glide-menu.tsx`** from scratch: refs map key→element, measure `offsetTop`/`offsetHeight` on hover/focus + on `activeKey` change + resize; `onMouseLeave` returns pill to active item; keyboard focus within list also glides (`focusin`). Reduced-motion: no transition.
- [ ] **Step 2: Integrate** each nav group list in `SidebarNav` inside `<GlideMenu activeKey={active? item.key : undefined}>`; nav items keep `<a>`, icons, `aria-current`, group labels. Remove now-redundant hover bg classes from items (pill provides it) but keep text colour/weight changes.
- [ ] **Step 3: Verify** build PASS; dev smoke (stubbed or DB-down — shell renders regardless): hover glides pill between items, active route pill rests correctly on `/` and after soft-nav to another route, keyboard Tab focus shows pill. Record observations.
- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/beautiful-ui/glide-menu.tsx apps/web/src/components/shell/SidebarNav.tsx apps/web/THIRD-PARTY-NOTICES.md
git commit -m "feat(web): add gliding hover indicator to sidebar nav"
```

### Task 3: Search palette (⌘K) in shell

**Files:**
- Create: `apps/web/src/components/beautiful-ui/search-palette.tsx`, `apps/web/src/lib/search-filter.ts`, `apps/web/src/lib/search-filter.test.ts`
- Modify: `apps/web/src/components/shell/AppShell.tsx` (mount palette + ⌘K listener + trigger), `apps/web/src/components/shell/PillTabs.tsx` or top bar in `AppShell.tsx` (Search button with ⌘K hint — wherever the top-bar tools render)

**Interfaces:**
- Produces: pure `filterPaletteItems<T extends {title: string; description?: string}>(items: readonly T[], query: string): T[]` (case-insensitive substring over title+description, trimmed query; empty query → all items, order preserved) in `src/lib/search-filter.ts`; `SearchPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void })` in `beautiful-ui/search-palette.tsx` (Radix Dialog-based via existing `Sheet`? No — use `Dialog` primitives from `@radix-ui/react-dialog` directly in this file with host-token styling, centred panel; listbox semantics: input + listbox options, `aria-activedescendant` or roving focus — implementer picks `aria-activedescendant` (simpler, one focus in input)).
- Palette items: the 8 `NAV_ITEMS` (title = label, description = `PAGE_META[pageKey].description`); Enter navigates via `next/navigation` `useRouter().push(href)`; mouse click same; Esc closes (Radix default + focus return to trigger via Radix).

- [ ] **Step 1: Write failing tests** for `filterPaletteItems`: empty query returns all in order; case-insensitive title match; description-only match; no match → `[]`; whitespace-only query → all; multiple matches preserve original order.
- [ ] **Step 2: Run to verify RED** (`pnpm --filter @zod/web exec vitest run src/lib/search-filter.test.ts` → module-not-found FAIL).
- [ ] **Step 3: Implement** `search-filter.ts`, then `search-palette.tsx` (adapt upstream `SearchList` visual pattern: grouped rows, kbd hints, empty state `No results for “<query>”` — copy the upstream empty-state treatment at token level; MIT header).
- [ ] **Step 4: Wire shell:** global `keydown` listener (metaKey||ctrlKey + `k`, ignore when typing in input/textarea/select/contentEditable — still allow toggle-close when palette open), Search button in top bar (`⌘K` kbd hint, `aria-label="Search pages"`), palette closes on navigate (route change) and unmount cleanup.
- [ ] **Step 5: Verify** tests GREEN; build PASS; smoke: ⌘K opens, typing filters, arrows+Enter navigate to `/pools`, Esc closes + focus returns to Search button, ⌘K while typing in Boards search input does NOT open palette.
- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/beautiful-ui/search-palette.tsx apps/web/src/lib/search-filter.ts apps/web/src/lib/search-filter.test.ts apps/web/src/components/shell/AppShell.tsx apps/web/src/components/shell/PillTabs.tsx
git commit -m "feat(web): add ⌘K search palette to the shell"
```
(Adjust the add-list to the top-bar file you actually touched; keep it to palette+shell files.)

### Task 4: Insight derivation (pure, TDD)

**Files:**
- Create: `apps/web/src/lib/insights.ts`, `apps/web/src/lib/insights.test.ts`

**Interfaces:**
- Produces: `deriveInsights(events: readonly MachineEventDto[], nowMs: number): InsightData[]` where `InsightData = { key: 'activity' | 'baton' | 'errors'; title: string; value: number; sub: string; buckets: number[] }` — always exactly 3 entries in that order; `buckets` always length 24, IST-aligned (see below); `value` = count within the 24h window for that series; `sub` = human summary (e.g. `12 machine events in the last 24h` — exact wording implementer's choice, tests pin values not prose except where noted).
- Bucket rule (exact): IST offset +05:30 (no DST). Let `istNow = nowMs + 19_800_000`; current bucket start (in shifted frame) = `floor(istNow / 3_600_000) * 3_600_000`; bucket *i* (0=oldest … 23=current) covers shifted-time `[start + (i-23)*3_600_000, start + (i-22)*3_600_000)`. An event at `ts` joins bucket of `ts + 19_800_000`. Events outside the 24h window (`ts < start-23h` shifted, or `ts > nowMs`) are ignored. Series: activity = all events; baton = `event.baton_to` truthy; errors = `status === 'error'`.
- Titles (exact): `Machine activity`, `Baton passes`, `Errors`.

- [ ] **Step 1: Write failing tests** (`insights.test.ts`, fixed `nowMs`): empty events → 3 entries, all-zero buckets/value 0; single event at `nowMs` → activity bucket[23]=1, value 1; event at UTC `2026-12-10T00:00:00Z` with `nowMs` = `2026-12-10T05:30:00Z` (IST 11:00) lands in IST-hour bucket (assert index via shifted math, not wall-clock of test runner TZ — set expectations in absolute bucket indices computed from the rule); baton/error filtering; event 25h old ignored; future event ignored; boundary event exactly at window start included, exactly at current-bucket end excluded; invalid `created` strings ignored (no throw).
- [ ] **Step 2: Run to verify RED** (module-not-found).
- [ ] **Step 3: Implement** `insights.ts` (type-only `MachineEventDto` import from `@/handlers/machine`).
- [ ] **Step 4: Run tests GREEN** + full web suite PASS.
- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/insights.ts apps/web/src/lib/insights.test.ts
git commit -m "feat(web): add pure insight derivation from machine events"
```

### Task 5: InsightCards port + Overview integration

**Files:**
- Create: `apps/web/src/components/beautiful-ui/insight-cards.tsx`
- Modify: `apps/web/src/components/pages/overview.tsx`

**Interfaces:**
- Consumes: `deriveInsights` (Task 4); `ZodApi.events({ limit: 100 })` (widened — see below); upstream `InsightCards` ported with `liveline` replaced by internal `Sparkbars({ buckets, height? })` (flex/div bars, host tokens, `role="img"` + `aria-label` with the series summary).
- Produces: `InsightCards({ insights }: { insights: InsightData[] })` — paged one-card-at-a-time carousel (prev/next + page indicator `1 / 3` pattern from upstream), MIT header. Overview: events fetch `limit: 8` → `limit: 100`; merged recent list still capped/rendered at 8 (slice at render or keep cap-8 merge for the feed and derive from the unmerged latest-100 fetch result — implementer picks one, Recent output identical); Live slots panel (section + `SLOTS=[]` dead path + count pill) removed; InsightCards panel in its place with title `Insights`; derivations run on each successful poll; when events empty → InsightCards empty state (no fake zeros chart — zero buckets with `No machine events in the last 24h` copy).

- [ ] **Step 1: Extract + port** `InsightCards` (drop `liveline`; sparkbars per Interfaces; token rewrites; MIT header). If upstream paging/drag behaviours conflict with simple buttons, keep buttons + indicator only.
- [ ] **Step 2: Integrate Overview** per Interfaces (fetch widen, panel swap, remove slots code paths incl. `activeAgents` `Math.max(..., slots.length)` → plain `stats.activeAgents` since slots gone — value identical).
- [ ] **Step 3: Verify** build PASS; web suite PASS; stubbed-API smoke: overview shows insights panel (activity card with sparkbars from stub events spanning hours), paging buttons cycle 3 cards, Recent still 8 rows, StatStrip unchanged, no Live slots panel; empty-events stub → empty state.
- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/beautiful-ui/insight-cards.tsx apps/web/src/components/pages/overview.tsx
git commit -m "feat(web): show Beautiful UI insight cards on overview"
```

### Task 6: TaskRows port + Pools integration

**Files:**
- Create: `apps/web/src/components/beautiful-ui/task-rows.tsx`
- Modify: `apps/web/src/components/pages/pools.tsx`

**Interfaces:**
- Consumes: upstream `TaskRows` ported (`TaskRow` shape: `{ key, label, amount?, status, step?, details?: {label, meta?}[] }` — keep upstream field names where present in extracted source).
- Produces: `TaskRows({ rows, ...upstream props })` port (MIT header, token rewrites, lucide status icons). Pools adapter (in `pools.tsx`): `PoolCard → TaskRow` mapping — label `` `${provider} · ${model}` ``, status mapping `READY→completed`, `ACTIVE→running`, `60s-COOLDOWN→sequence`, `DAILY-CAP→failed` (visual only), `amount` = `` `${callsToday} calls` ``, details = errors today, cooldowns today, last tool + `fmtDuration(lastDurationMs)`, and the existing `cooldownLabel(pool, nowMs)` text **verbatim** (`cooldown {ceil}s` / `ready`) as a detail row. Stat strip, poll 10s, 1s tick, rethrow reporting unchanged. Card grid replaced by the rows list (expanded/collapsed per upstream toggle).

- [ ] **Step 1: Extract + port** `TaskRows`; note upstream status vocabulary in report.
- [ ] **Step 2: Integrate Pools** per Interfaces (adapter in-page; remove `PoolBucketCard` grid rendering, keep `cooldownLabel` fn + tick logic).
- [ ] **Step 3: Verify** build PASS; suite PASS; stubbed smoke: buckets render as rows with correct state pills, cooling bucket shows `cooldown Ns` and ticks down to `ready` across the boundary (stub `cooldownUntil` ~2s out), expandable details show metrics.
- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/beautiful-ui/task-rows.tsx apps/web/src/components/pages/pools.tsx
git commit -m "feat(web): render pool buckets as Beautiful UI task rows"
```

### Task 7: Thinking + ToolChips + CodeBlock ports, Glass trace integration

**Files:**
- Create: `apps/web/src/components/beautiful-ui/{thinking,tool-chips,code-block}.tsx`
- Modify: `apps/web/src/components/pages/glass.tsx`
- Modify: `apps/web/app/globals.css` (shimmer CSS if Thinking needs it — CSS-only, reduced-motion guarded)

**Interfaces:**
- Consumes: upstream `ThinkingState` (steps with expandable bodies), `ToolChips` (compact tool-call chips/cluster), `CodeBlock` (line-numbered listing). Ports keep upstream export names; MIT headers; token rewrites; any `glimm` usage → CSS shimmer class in globals.
- Glass trace Sheet integration (exact): stats header (calls / wall time / errors) retained as today; waterfall lanes **replaced** by `ThinkingState` steps — one step per trace event (ascending, as today): step label = `event.tool || event.event_type`, meta = duration (`fmtDuration` or `instant`) + status pill text, expanded body = `CodeBlock` with lines from [`provider · model`, `step`, detail/`output_summary`/`input_summary`, `url`] filtered to non-empty (plain text, numbered). `ToolChips` renders the sheet sub-header summary (`{n} tool calls` + trace id short). Fetch (`trace_id, limit 200`), stale-token guard, `?trace=` deep link, focus return, pause/cursor/reel/feed behaviour all unchanged.

- [ ] **Step 1: Extract + port** the three components; report per-component upstream props actually used vs dropped (e.g. ToolChips portal diff preview — drop portal preview if it needs the upstream atoms; keep chip cluster).
- [ ] **Step 2: Integrate Glass trace** per Interfaces; remove waterfall lane rendering + `WF_COLORS` hex map.
- [ ] **Step 3: Verify** build PASS; suite PASS; stubbed smoke: open trace from feed row + `?trace=` deep link, steps expand to code lines, stats match stub events, Esc closes + focus returns, feed/pause/pagination untouched.
- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/beautiful-ui/thinking.tsx apps/web/src/components/beautiful-ui/tool-chips.tsx apps/web/src/components/beautiful-ui/code-block.tsx apps/web/src/components/pages/glass.tsx apps/web/app/globals.css
git commit -m "feat(web): render glass traces as Beautiful UI thinking steps"
```
(Trim globals.css from the add-list only if untouched.)

### Task 8: Flowchart strip + Flow integration

**Files:**
- Create: `apps/web/src/components/beautiful-ui/flowchart-strip.tsx`
- Modify: `apps/web/src/components/pages/flow.tsx`

**Interfaces:**
- Consumes: upstream `Flowchart` (trigger/condition nodes on dotted canvas) ported minimally as `FlowchartStrip({ stages }: { stages: Array<{ key: string; label: string; hint: string; count: number }> })` — horizontal node chain with connectors on dotted background (CSS radial-gradient dots in globals or inline style with host token colour), each node shows stage label + count; MIT header; token rewrites.
- Flow page: strip renders above the existing kanban (kanban/cards/poll 10s/manual refresh/updated label unchanged); strip data from the same `counts` + `STAGE_META` already used by columns; loading state: strip hidden until first data (kanban loading behaviour unchanged).

- [ ] **Step 1: Extract + port** flowchart styling/nodes into `FlowchartStrip` (adapt upstream node visuals; no gotchas from upstream interactivity — nodes are static).
- [ ] **Step 2: Integrate Flow** per Interfaces.
- [ ] **Step 3: Verify** build PASS; suite PASS; stubbed smoke: strip counts equal kanban column counts, updates on poll tick, error/loading states sane (no strip, kanban error label as today).
- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/beautiful-ui/flowchart-strip.tsx apps/web/src/components/pages/flow.tsx
git commit -m "feat(web): add Beautiful UI flowchart strip to pipeline flow"
```

### Task 9: Filter pills + Boards integration

**Files:**
- Create: `apps/web/src/components/beautiful-ui/filter-pills.tsx`
- Modify: `apps/web/src/components/pages/boards.tsx`

**Interfaces:**
- Produces: `FilterPills({ label, options, value, onChange }: { label: string; options: ReadonlyArray<{ value: string; label: string }>; value: string; onChange: (value: string) => void })` — radiogroup of pill buttons (`role="radiogroup"` aria-label=label; each `role="radio"` `aria-checked`; roving tabindex: checked option `tabIndex=0`, others `-1`; ←/→ move+select, Home/End first/last, Space/Enter select focused). Styled from upstream `FilterTable` pill visuals (token-rewritten, MIT header in file noting pattern source).
- Boards: remove the status `NativeSelect` (`id="f-status"`) and its label; render `<FilterPills label="Status" options={[{value:'',label:'All'}, ...statuses]} value={filters.status} onChange={...same setter as select...} />` in a full-width toolbar row (toolbar restructure: chips row spans width, other filters keep current layout). Statuses exactly: `candidate audited routed rejected tombstoned expired` (verify against `BoardsFilterSchema` + current select options in `boards.tsx` — current options govern). `buildBoardsParams` and the `status` param path unchanged; Reset clears chip to `All` (value `''`) like the select did.

- [ ] **Step 1: Port** pill visuals from upstream `FilterTable` into `filter-pills.tsx` with radiogroup semantics per Interfaces (this is a pattern port, not the whole table).
- [ ] **Step 2: Integrate Boards** per Interfaces; delete the status select block; keep all other filters/tabs/drawer/poll 30s untouched.
- [ ] **Step 3: Verify** build PASS; suite PASS (incl. boards-params tests); stubbed smoke: chips render, click `routed` → request carries `status=routed` (check network), keyboard: Tab lands once on chip group, arrows move+select, Home/End work, Reset returns to All, channel tabs/table/drawer unchanged.
- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/beautiful-ui/filter-pills.tsx apps/web/src/components/pages/boards.tsx
git commit -m "feat(web): replace boards status select with filter pills"
```

### Task 10: Final verification + attribution audit

**Files:**
- Modify only on failure: whatever the checks surface (small fixes in-scope; anything larger → report DONE_WITH_CONCERNS with specifics, do not expand scope).

**Interfaces:**
- Consumes: all previous tasks. Produces: verified integrated dashboard.

- [ ] **Step 1: Attribution/deps audit**

Run: `grep -rn "Ported from Beautiful UI" apps/web/src/components/beautiful-ui/` (every ported file except `glide-menu.tsx` hits exactly once; `glide-menu.tsx` hits the inspiration-credit wording instead); `grep -rn "central-icons\|glimm\|liveline\|cmdk" apps/web/src apps/web/package.json` → no hits; `git diff --stat <base>..HEAD -- apps/web/app/api apps/web/src/handlers apps/web/src/lib/db.ts` empty (use the branch base you started from).
Expected: all clean.

- [ ] **Step 2: Full suite + build**

Run: `pnpm test` (root) and `pnpm --filter @zod/web build`.
Expected: all passing (baseline 938 root / 78 web + new tests); build lists 8 routes.

- [ ] **Step 3: Stubbed-API browser smoke matrix** (playwright-core route interception with handler-shaped fixtures, as in the cutover smoke): pixel loader on a slow route; ⌘K palette (open/filter/navigate/Esc/focus-return); glide pill hover+active; overview insights (3 cards, sparkbars, paging, empty state) + Recent still 8; pools rows + cooldown tick to ready; glass trace steps + code detail + `?trace=`; flow strip counts = kanban counts; boards chips → `status` param + keyboard radiogroup + Reset. Record per-check results in the report (and commit body).

- [ ] **Step 4: Commit** (verification fixes only, if any; otherwise an empty-touch commit is not needed — if no fixes were required, commit nothing and say so in the report with the audit evidence):

```bash
git add <only files fixed in this task, if any>
git commit -m "fix(web): address Beautiful UI integration verification findings"
```

## Self-Review Notes (author)

- Spec coverage: verdict table → T1 (Loading), T2 (SidebarNav-lite/glide), T3 (Search), T4+T5 (InsightCards+data/placement), T6 (TaskRows), T7 (Thinking/ToolChips/CodeBlock), T8 (Flowchart), T9 (FilterTable pills); Skip rows need no task; attribution/grep → T1+T10; verification → T10 (+ per-task smokes). Overview fetch widening + Live-slots replacement + Boards select replacement are the three user-decided exceptions to prior parity, all pinned in Global Constraints.
- Type consistency: `deriveInsights`/`InsightData` (T4) consumed verbatim in T5; `FilterPills` props (T9) single definition; `NAV_ITEMS` consumption (T3) matches existing shell exports; upstream export names preserved in ports (LoadingState/ThinkingState/ToolChips/TaskRows/InsightCards/CodeBlock/Flowchart-as-FlowchartStrip).
- Proportion: plan is longer than the spec mainly because extraction/adaptation steps must be explicit per component; bodies are nonetheless left to implementers (signatures + pinned behaviours only).
