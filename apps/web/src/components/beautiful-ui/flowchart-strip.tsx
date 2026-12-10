// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { Fragment } from 'react';

import { fmtNumber } from '@/lib/format';

/* ─────────────────────────────────────────────────────────
 * FLOWCHART STRIP — a static horizontal node chain on a
 * dotted editor canvas, adapted from upstream `Flowchart`:
 * upstream renders a vertical pair of draggable cards (a
 * Trigger step and an If/Else condition card with real
 * dropdown chips) joined by measured bezier connectors.
 * For Zod's pipeline the chain is horizontal and static:
 * one node per stage, kind pill above a card showing the
 * stage count with the stage hint as its caption. Upstream
 * dragging, selection, condition dropdowns, measured
 * layout (measured heights), demo nodes, and the
 * purple/amber hues are dropped; connectors become straight
 * host-token lines between equally sized cards.
 * ───────────────────────────────────────────────────────── */

export type FlowchartStage = {
  key: string;
  label: string;
  hint: string;
  count: number;
};

export function FlowchartStrip({ stages }: { stages: Array<FlowchartStage> }) {
  if (!stages.length) return null;

  const summary = `Pipeline: ${stages
    .map((stage) => `${stage.label} ${fmtNumber(stage.count)}`)
    .join(', ')}`;

  return (
    <div
      role="img"
      aria-label={summary}
      className="overflow-x-auto rounded-lg border border-border bg-background"
      style={{
        backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1.25px)',
        backgroundSize: '22px 22px',
        backgroundPosition: 'center',
      }}
    >
      <div aria-hidden="true" className="flex min-w-[680px] items-stretch px-4 py-4">
        {stages.map((stage, i) => (
          <Fragment key={stage.key}>
            {i > 0 ? (
              /* connector aligned to card centres: the 30px top pad
                 offsets the kind pill (h-6) + gap (gap-1.5) above it */
              <div className="flex w-8 shrink-0 items-center self-stretch pt-[30px]">
                <span className="h-px w-full bg-muted-foreground/40" />
              </div>
            ) : null}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
              <span className="inline-flex h-6 items-center rounded-[6px] bg-muted px-2 text-[11.5px] font-medium text-muted-foreground">
                {stage.label}
              </span>
              <div className="w-full flex-1 rounded-[18px] border border-border bg-card p-2.5">
                <span className="block text-[20px] leading-tight font-semibold text-foreground tabular-nums">
                  {fmtNumber(stage.count)}
                </span>
                <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                  {stage.hint}
                </span>
              </div>
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
