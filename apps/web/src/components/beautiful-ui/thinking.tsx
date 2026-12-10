// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';

/* ─────────────────────────────────────────────────────────
 * THINKING — expandable agent trace adapted from upstream
 * `ThinkingState`: a vertical rail with a settled check per
 * step, a label + meta row, and a chevron-toggleable body.
 *
 * Upstream is a self-playing demo: a `STAGES` timer reveals
 * rows over ~7s behind a shimmering header (`Thinking` →
 * `Thought for 4 seconds`), with four content variants
 * (Steps / Reasoning / Search / Coding) and demo rows.
 * Zod traces are historical data, so the port is
 * data-driven and static: no sequence timer, no working
 * header, and no variant switching. Each step carries an
 * optional expandable `body` (upstream rows have none —
 * Glass passes a `CodeBlock` there). The header button,
 * `onSettled`, `icon` override, query row, search links,
 * add/del counts, and Coding tool-selection are dropped;
 * the rail, check glyph, label/meta grammar, and the
 * grid-rows expand transition are kept.
 * ───────────────────────────────────────────────────────── */

/* One trace step: `label` is upstream row `primary`, `meta`
 * is upstream row `secondary` (generalised to a node so
 * callers can embed a status pill), `body` renders when the
 * step is expanded. Steps without a body are plain rows. */
export type ThinkingStep = {
  key: string;
  label: string;
  meta?: ReactNode;
  body?: ReactNode;
};

export function ThinkingState({
  steps,
  className,
}: {
  steps: ThinkingStep[];
  className?: string;
}) {
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set());

  const toggle = (key: string) =>
    setOpenKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className={cn('relative ml-[5px] pl-4', className)}>
      <span aria-hidden="true" className="absolute top-2 bottom-2 left-[3px] w-px bg-border" />
      <div className="flex flex-col gap-1 py-1">
        {steps.map((step) => {
          const expandable = step.body !== undefined && step.body !== null;
          const open = openKeys.has(step.key);
          const rowClass =
            'flex min-h-7 w-full items-center gap-2 rounded-md px-1.5 py-0.5 text-left';
          const content = (
            <>
              <Check
                size={14}
                strokeWidth={2.5}
                aria-hidden="true"
                className="shrink-0 text-muted-foreground"
              />
              <span
                title={step.label}
                className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground"
              >
                {step.label}
              </span>
              {step.meta ? (
                <span className="flex shrink-0 items-center gap-1.5">{step.meta}</span>
              ) : null}
              {expandable ? (
                <ChevronDown
                  size={14}
                  strokeWidth={2.2}
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
                />
              ) : null}
            </>
          );
          return (
            <div key={step.key}>
              {expandable ? (
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggle(step.key)}
                  className={`${rowClass} transition-colors duration-150 hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none`}
                >
                  {content}
                </button>
              ) : (
                <div className={rowClass}>{content}</div>
              )}
              {expandable ? (
                <div
                  className="grid transition-[grid-template-rows,opacity] duration-300 motion-reduce:transition-none"
                  style={{
                    gridTemplateRows: open ? '1fr' : '0fr',
                    opacity: open ? 1 : 0,
                    transitionTimingFunction: 'cubic-bezier(0.23, 1, 0.32, 1)',
                  }}
                >
                  <div className="overflow-hidden">
                    {/* indent aligns the body under the label (px-1.5 + glyph + gap) */}
                    <div className="mt-1 mb-2 ml-7">{step.body}</div>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
