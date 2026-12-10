// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { cn } from '@/lib/utils';

/* ─────────────────────────────────────────────────────────
 * CODE BLOCK — line-numbered listing adapted from upstream
 * `CodeBlock`'s Code view: a muted panel, a gutter line,
 * and numbered rows whose text wraps.
 *
 * Upstream also has a Diff view (old/new gutters, word-level
 * highlights), a filename header with a clipboard Copy
 * button, and regex syntax colouring (`highlight`). Zod
 * feeds it plain-text detail lines, so the port keeps only
 * the numbered listing: the Diff variant/diff rows, the
 * `filename`/`code`/`labels`/`onCopy` header props, and
 * syntax highlighting are dropped. Lines render verbatim
 * as plain text; gutter numbers are `aria-hidden`.
 * ───────────────────────────────────────────────────────── */

export function CodeBlock({
  lines,
  className,
}: {
  lines: string[];
  className?: string;
}) {
  if (lines.length === 0) return null;

  return (
    <div className={cn('overflow-hidden rounded-lg border border-border bg-muted', className)}>
      <div className="py-3 font-mono text-[12.5px] leading-[1.65] text-foreground">
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-5 w-px bg-border"
          />
          {/* index key: detail lines can repeat verbatim across steps */}
          {lines.map((line, index) => (
            <div key={index} className="grid grid-cols-[20px_minmax(0,1fr)] items-start">
              <span
                aria-hidden="true"
                className="select-none text-center text-[11px] text-muted-foreground tabular-nums"
              >
                {index + 1}
              </span>
              <code className="pr-3 pl-1 break-words whitespace-pre-wrap">{line}</code>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
