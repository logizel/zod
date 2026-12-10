# Third-party notices

## Beautiful UI

Portions of this dashboard are ported from [Beautiful UI](https://www.beautifului.dev/),
adapted for Zod (host tokens, lucide icons, no new dependencies).

Ported files:

- `src/components/beautiful-ui/loading-state.tsx` — pixel-grid `LoadingState`
  (Drive/Dots/Orbit variants; the upstream Surfer variant, which depends on an
  externally hosted video asset, is omitted)
- `src/components/beautiful-ui/glide-menu.tsx` — gliding hover indicator
  reimplemented for Zod, inspired by Beautiful UI's `GlideMenu`
  (not copied source)
- `src/components/beautiful-ui/search-palette.tsx` — ⌘K `SearchPalette`
  adapted from upstream `SearchList` (grouped rows, empty state)
- `src/components/beautiful-ui/insight-cards.tsx` — paged `InsightCards`
  carousel (the upstream chart library replaced by internal sparkbars)
- `src/components/beautiful-ui/task-rows.tsx` — expandable `TaskRows`
  (upstream demo sequence animation dropped; statuses render statically)
- `src/components/beautiful-ui/thinking.tsx` — expandable-step
  `ThinkingState` (upstream self-playing demo sequence and variants
  dropped; steps render statically with expandable bodies)
- `src/components/beautiful-ui/tool-chips.tsx` — `ToolChips` summary
  chip cluster (upstream demo sequence, expandable rows, and portal
  diff preview dropped)
- `src/components/beautiful-ui/code-block.tsx` — line-numbered
  `CodeBlock` listing (upstream Diff view, header/copy, and syntax
  highlighting dropped; lines render as plain text)
- `src/components/beautiful-ui/flowchart-strip.tsx` — static
  horizontal `FlowchartStrip` node chain on a dotted canvas
  (upstream dragging, selection, condition dropdowns, and measured
  bezier connectors dropped; nodes render statically)
- `src/components/beautiful-ui/filter-pills.tsx` — `FilterPills` chip
  radiogroup adapted from upstream `FilterTable` filter chips
  (upstream status dots and count badges dropped; options carry
  only value + label)

MIT License

Copyright (c) 2026 Shane Levine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
