// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { useState } from 'react';
import { Activity, ChevronLeft, ChevronRight } from 'lucide-react';

import { fmtNumber } from '@/lib/format';
import type { InsightData } from '@/lib/insights';

/* ─────────────────────────────────────────────────────────
 * INSIGHT CARDS — one-at-a-time paged mini-visualizations
 * ("Insights ‹ 1 / 3 ›") adapted from upstream `InsightCards`:
 * prev/next chevron buttons + page indicator only (upstream
 * autoplay/drag behaviours dropped), and the upstream chart
 * library replaced by internal flex/div sparkbars on host tokens. Upstream
 * per-card demo content (compare/anomaly/allocation) is
 * replaced by one generic card driven by `InsightData`.
 * ───────────────────────────────────────────────────────── */

/** Per-series bar colour (host tokens): neutral primary, errors destructive. */
const BAR_CLASSES: Record<InsightData['key'], string> = {
  activity: 'bg-primary',
  baton: 'bg-primary/65',
  errors: 'bg-destructive',
};

/**
 * Hourly sparkbars: 24 flex bars bottom-aligned to the container baseline,
 * heights proportional to the series max (zero buckets render as 2px ticks).
 * Exposed to assistive tech as a single image whose label carries the
 * series summary and the full hourly counts (oldest → newest).
 */
function Sparkbars({
  buckets,
  height = 88,
  label,
  barClass,
}: {
  buckets: number[];
  height?: number;
  label: string;
  barClass: string;
}) {
  const max = Math.max(0, ...buckets);
  return (
    <div
      role="img"
      aria-label={label}
      className="flex items-end gap-[2px] border-b border-border"
      style={{ height }}
    >
      {buckets.map((value, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={`min-h-[2px] flex-1 rounded-t-[2px] ${value > 0 ? barClass : 'bg-border'}`}
          style={{ height: value > 0 && max > 0 ? `${Math.max(8, (value / max) * 100)}%` : 0 }}
        />
      ))}
    </div>
  );
}

function InsightCard({ insight }: { insight: InsightData }) {
  const label = `${insight.title}: ${insight.sub}. Hourly counts over the last 24 hours (oldest to newest): ${insight.buckets.join(', ')}.`;

  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-foreground">{insight.title}</span>
        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
          Last 24h
        </span>
      </div>
      <div className="mt-1.5 text-[20px] leading-none font-semibold tracking-[-0.01em] text-foreground tabular-nums">
        {fmtNumber(insight.value)}
      </div>
      <div className="mt-2 overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-2.5 py-1.5">
          <span className="text-[11px] text-muted-foreground tabular-nums">Last 24 hours</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
            Hourly · IST
          </span>
        </div>
        <div className="px-2.5 pt-3 pb-2">
          <Sparkbars buckets={insight.buckets} label={label} barClass={BAR_CLASSES[insight.key]} />
        </div>
      </div>
    </div>
  );
}

export function InsightCards({ insights }: { insights: InsightData[] }) {
  const [page, setPage] = useState(0);

  // No events in the window (all series zero): empty state, no zero-chart
  // presented as data, and no pager for cards that carry no series.
  if (insights.length === 0 || insights.every((insight) => insight.value === 0)) {
    return (
      <div className="flex flex-col items-center justify-center gap-1 px-4 py-8 text-center">
        <span
          aria-hidden="true"
          className="mb-1.5 flex size-8 items-center justify-center rounded-md bg-accent text-muted-foreground"
        >
          <Activity size={15} />
        </span>
        <span className="text-[13px] font-medium text-foreground">
          No machine events in the last 24h
        </span>
        <span className="text-[12px] text-muted-foreground">
          Hourly activity will appear here once workers start reporting.
        </span>
      </div>
    );
  }

  const safePage = Math.min(page, insights.length - 1);
  const insight = insights[safePage];

  const move = (direction: -1 | 1) => {
    setPage((current) => (current + direction + insights.length) % insights.length);
  };

  return (
    <div className="w-full">
      {/* pager header */}
      <div className="flex items-center justify-between">
        <span aria-live="polite" className="text-[13px] text-muted-foreground tabular-nums">
          {safePage + 1} / {insights.length}
        </span>
        <span className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Previous insight"
            onClick={() => move(-1)}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-[background-color,color,transform] duration-100 hover:bg-accent hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.96] motion-reduce:transform-none motion-reduce:transition-none"
          >
            <ChevronLeft size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next insight"
            onClick={() => move(1)}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-[background-color,color,transform] duration-100 hover:bg-accent hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.96] motion-reduce:transform-none motion-reduce:transition-none"
          >
            <ChevronRight size={13} aria-hidden="true" />
          </button>
        </span>
      </div>

      {/* page content */}
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{insight.sub}</p>
      <div className="mt-2">
        <InsightCard insight={insight} />
      </div>
    </div>
  );
}
