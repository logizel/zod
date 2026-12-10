// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { cn } from '@/lib/utils';

/* ─────────────────────────────────────────────────────────
 * TOOL CHIPS — compact summary cluster adapted from
 * upstream `ToolChips`: a header label plus inline chips
 * (field-tinted pills) summarising an agent run.
 *
 * Upstream also plays a demo sequence (`STEP_MS` timer)
 * revealing expandable tool rows, then file-diff chips
 * whose hover/focus opens a portal diff preview. For Zod
 * the port keeps only the chip cluster (the Glass sheet
 * sub-header summary): the sequence, expandable rows,
 * diff chips, and the portal diff preview (with its
 * `diffs`/`diffLines` props) are dropped, along with the
 * `onOpenChange`/`onToggleRow` callbacks and the demo
 * `ROWS`/`DIFFS` data. `label` carries the run summary
 * text (upstream `labels.header`).
 * ───────────────────────────────────────────────────────── */

/* One summary chip. `text` is the visible pill text;
 * `title` defaults to it (pass the full value for a
 * truncated/shortened chip). */
export type ToolChip = {
  key: string;
  text: string;
  title?: string;
  mono?: boolean;
};

export function ToolChips({
  label,
  chips = [],
  className,
}: {
  label?: string;
  chips?: ToolChip[];
  className?: string;
}) {
  if (!label && chips.length === 0) return null;

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {label ? (
        <span className="text-[12.5px] text-muted-foreground tabular-nums">{label}</span>
      ) : null}
      {chips.map((chip) => (
        <span
          key={chip.key}
          title={chip.title ?? chip.text}
          className={cn(
            'inline-flex h-7 min-w-0 items-center rounded-md border border-border bg-muted px-2 text-[11.5px] text-foreground',
            chip.mono && 'font-mono',
          )}
        >
          <span className="truncate">{chip.text}</span>
        </span>
      ))}
    </div>
  );
}
