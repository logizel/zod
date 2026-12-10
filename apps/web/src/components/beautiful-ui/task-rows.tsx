// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';

/* ─────────────────────────────────────────────────────────
 * TASK ROWS — expandable status rows adapted from upstream
 * `TaskRows`: a leading status badge/spinner, label, amount,
 * a state pill, and a chevron-toggleable detail list.
 *
 * Upstream status vocabulary is `"done" | "running" |
 * "sequence"`: `"done"` is a static green check + `Completed`
 * pill, `"running"` is an active spinner ring showing `step`
 * with no pill, and `"sequence"` is animation-driven
 * (pending spinner → failed + retry → completed) driven by
 * a demo tick timer. For Zod's data-driven rows that
 * animation is dropped: every status renders statically —
 * `"done"`/`"completed"` (alias) green check + Completed
 * pill, `"running"` active spinner + Running pill,
 * `"sequence"` inactive spinner + Paused pill, and
 * `"failed"` (promoted from the sequence's transient failed
 * phase to a static status) red X + Failed pill. Pill text
 * defaults to Completed/Failed/Running/Paused and can be
 * overridden per status via `labels` (Pools passes the
 * handler state labels). The demo rows and the demo-only
 * auto-expand/tick behaviours are dropped; rows start
 * collapsed and toggle manually.
 * ───────────────────────────────────────────────────────── */

function SpinnerRing({ active, children }: { active?: boolean; children?: React.ReactNode }) {
  const size = 24,
    stroke = 2;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        className={`absolute inset-0${active ? ' motion-safe:animate-spin' : ''}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
        />
        {active && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * 0.28} ${c * 0.72}`}
          />
        )}
      </svg>
      <span className="relative text-[10.5px] font-semibold text-foreground tabular-nums">
        {children}
      </span>
    </span>
  );
}

function StatusBadge({ tone, children }: { tone: 'red' | 'green'; children: React.ReactNode }) {
  return (
    <span
      className={`flex size-5.5 shrink-0 items-center justify-center rounded-full text-white animate-in zoom-in-95 fill-mode-both motion-reduce:animate-none ${
        tone === 'red' ? 'bg-red-500' : 'bg-emerald-500'
      }`}
      style={{ animationDuration: '300ms' }}
    >
      {children}
    </span>
  );
}

/* One detail line shown when a task row is expanded. */
export type TaskDetail = { label: string; meta?: string };

export type TaskRowStatus = 'done' | 'completed' | 'running' | 'sequence' | 'failed';

/* A single task row.
 *  - "done"/"completed" → green check badge + completed pill (static)
 *  - "running"          → active spinner showing `step` + running pill (static)
 *  - "sequence"         → inactive spinner showing `step` + paused pill (static)
 *  - "failed"           → red X badge + failed pill (static)
 */
export type TaskRow = {
  key: string;
  label: string;
  amount?: string;
  status: TaskRowStatus;
  step?: number;
  details?: TaskDetail[];
};

export type TaskRowsLabels = {
  completed: string;
  failed: string;
  running?: string;
  paused?: string;
};

const DEFAULT_LABELS: Required<TaskRowsLabels> = {
  completed: 'Completed',
  failed: 'Failed',
  running: 'Running',
  paused: 'Paused',
};

export function TaskRows({
  variant = 'Capsules',
  rows,
  labels,
  className,
  onToggleRow,
}: {
  variant?: string;
  rows: TaskRow[];
  labels?: Partial<TaskRowsLabels>;
  className?: string;
  onToggleRow?: (key: string, open: boolean) => void;
}) {
  const [manualOpen, setManualOpen] = useState<Record<string, boolean>>({});
  const copy = { ...DEFAULT_LABELS, ...labels };

  const badgeFor = (row: TaskRow) => {
    if (row.status === 'done' || row.status === 'completed')
      return (
        <StatusBadge tone="green">
          <Check size={13} strokeWidth={3.5} aria-hidden="true" />
        </StatusBadge>
      );
    if (row.status === 'failed')
      return (
        <StatusBadge tone="red">
          <X size={12} strokeWidth={3.5} aria-hidden="true" />
        </StatusBadge>
      );
    if (row.status === 'running') return <SpinnerRing active>{row.step}</SpinnerRing>;
    return <SpinnerRing>{row.step}</SpinnerRing>;
  };

  const pillBase =
    'inline-flex h-5.5 shrink-0 items-center rounded-full px-2 text-[11.5px] font-medium animate-in fade-in-0 fill-mode-both motion-reduce:animate-none';
  const pillFor = (row: TaskRow) => {
    if (row.status === 'done' || row.status === 'completed')
      return (
        <span
          className={`${pillBase} bg-emerald-500/10 text-emerald-400`}
          style={{ animationDuration: '200ms' }}
        >
          {copy.completed}
        </span>
      );
    if (row.status === 'running')
      return (
        <span
          className={`${pillBase} bg-emerald-500/10 text-emerald-400`}
          style={{ animationDuration: '200ms' }}
        >
          {copy.running}
        </span>
      );
    if (row.status === 'failed')
      return (
        <span
          className={`${pillBase} bg-red-500/10 text-red-400`}
          style={{ animationDuration: '200ms' }}
        >
          {copy.failed}
        </span>
      );
    return (
      <span
        className={`${pillBase} bg-amber-500/10 text-amber-400`}
        style={{ animationDuration: '200ms' }}
      >
        {copy.paused}
      </span>
    );
  };

  const list = variant === 'List';
  return (
    <div
      className={`flex w-full flex-col ${
        list
          ? 'gap-0 overflow-hidden rounded-lg border border-border bg-card'
          : 'gap-2'
      }${className ? ` ${className}` : ''}`}
    >
      {rows.map((row, i) => {
        const open = manualOpen[row.key] ?? false;
        return (
          <div
            key={row.key}
            className={`self-stretch overflow-hidden transition-[border-radius,background-color] duration-300 hover:bg-accent motion-reduce:transition-none animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-both motion-reduce:animate-none ${
              list ? 'border-b border-border last:border-0' : 'border border-border bg-card'
            }`}
            style={{
              borderRadius: list ? 0 : open ? 14 : 22,
              animationDelay: `${i * 80}ms`,
              animationDuration: '450ms',
            }}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => {
                setManualOpen((current) => ({ ...current, [row.key]: !open }));
                onToggleRow?.(row.key, !open);
              }}
              className="flex h-11 w-full items-center gap-2.5 px-2.5 text-left focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex size-6 shrink-0 items-center justify-center">
                {badgeFor(row)}
              </span>
              <span
                title={row.label}
                className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground"
              >
                {row.label}
              </span>
              {row.amount ? (
                <span className="text-[12.5px] text-muted-foreground tabular-nums">
                  {row.amount}
                </span>
              ) : null}
              {pillFor(row)}
              <span
                aria-hidden="true"
                className="-ml-2 flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground"
              >
                <ChevronDown
                  size={15}
                  strokeWidth={2.2}
                  className="transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: open ? 'rotate(180deg)' : 'rotate(0)' }}
                />
              </span>
            </button>

            {/* dropdown detail — same expandable grammar as Chain of Thought */}
            <div
              className="grid transition-[grid-template-rows,opacity] duration-300 motion-reduce:transition-none"
              style={{
                gridTemplateRows: open ? '1fr' : '0fr',
                opacity: open ? 1 : 0,
                transitionTimingFunction: 'cubic-bezier(0.23, 1, 0.32, 1)',
              }}
            >
              <div className="overflow-hidden">
                <div className="mb-2.5 grid grid-cols-[24px_1fr] gap-2.5 px-2.5">
                  <span aria-hidden className="mx-auto h-full w-px bg-border" />
                  <div className="flex flex-col gap-1.5">
                    {/* index key: detail labels can tick (cooldown countdown) and must not remount/replay */}
                    {(row.details ?? []).map((d, j) => (
                      <div
                        key={j}
                        className={
                          open
                            ? 'flex items-center justify-between animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-both motion-reduce:animate-none'
                            : 'flex items-center justify-between'
                        }
                        style={
                          open
                            ? {
                                animationDelay: `${120 + j * 100}ms`,
                                animationDuration: '300ms',
                              }
                            : undefined
                        }
                      >
                        <span className="text-[12px] text-muted-foreground">{d.label}</span>
                        {d.meta ? (
                          <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums">
                            {d.meta}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
