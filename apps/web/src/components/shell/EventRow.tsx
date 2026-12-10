'use client';

import type { KeyboardEvent } from 'react';
import {
  Activity,
  Clock,
  Database,
  Download,
  ExternalLink,
  Filter,
  NotebookPen,
  RefreshCw,
  Route,
  Search,
  Send,
  Shuffle,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { MachineEventDto } from '@/handlers/machine';
import {
  fmtDateTime,
  fmtDuration,
  fmtTime,
  hostOf,
  pillClass,
  pipelineClass,
  statusLabel,
  timeAgo,
  type PipelineKind,
} from '@/lib/format';
import { cn } from '@/lib/utils';

// Port of `EVENT_ICONS` in `shell.js` (lucide equivalents).
const EVENT_ICONS: Record<string, LucideIcon> = {
  llm: Sparkles,
  fetch: Download,
  sanitize: Filter,
  dedup: Shuffle,
  orchestrator: Route,
  discord: Send,
  scheduler: Clock,
  scout: Search,
  scratchpad: NotebookPen,
  gc: RefreshCw,
  db: Database,
  system: Activity,
};

// Neutral badge with a per-pipeline dot (vanilla `.pipe-tag` tints dropped).
const PIPELINE_DOT_CLASSES: Record<PipelineKind, string> = {
  events: 'bg-violet-400',
  jobs: 'bg-orange-400',
  loot: 'bg-emerald-400',
  local: 'bg-sky-400',
  social: 'bg-rose-400',
  other: 'bg-muted-foreground',
};

/**
 * Muted neutral pipeline tag: a dot tinted by `pipelineClass(kind)` plus
 * the pipeline label text (defaults to `kind` as passed).
 */
export function PipelineBadge({
  kind,
  label,
}: {
  kind: PipelineKind | string;
  label?: string;
}) {
  const resolved = pipelineClass(kind);
  return (
    <Badge
      variant="outline"
      className="shrink-0 gap-1.5 border-border bg-muted font-medium text-muted-foreground"
    >
      <span
        aria-hidden="true"
        className={cn('size-1.5 shrink-0 rounded-full', PIPELINE_DOT_CLASSES[resolved])}
      />
      {label ?? kind}
    </Badge>
  );
}

/**
 * One machine-event row — port of `shell.js` `eventRow`: type icon, time,
 * tool/step/agent, model chip, pipeline tag, `429 →` baton chip, truncated
 * detail, source-host link, status badge, and duration. When `interactive`,
 * the row is a button (click / Enter / Space call `onOpen(event)`); the
 * source link stops propagation so it never triggers the row handler.
 */
export function EventRow({
  event,
  compact,
  interactive,
  absolute,
  onOpen,
}: {
  event: MachineEventDto;
  compact?: boolean;
  interactive?: boolean;
  absolute?: boolean;
  onOpen?: (event: MachineEventDto) => void;
}) {
  const type = event.event_type || 'system';
  const Icon = EVENT_ICONS[type.toLowerCase()] ?? Activity;
  const model = [event.provider, event.model].filter(Boolean).join(' · ');
  const detail = event.detail || event.output_summary || event.input_summary || '';
  const time = absolute ? fmtTime(event.created) : timeAgo(event.created);

  function handleKeyDown(keyboardEvent: KeyboardEvent<HTMLElement>) {
    // Ignore keydowns from nested interactive elements (e.g. the source
    // link) so their own Enter/Space activation is not hijacked.
    if (keyboardEvent.target !== keyboardEvent.currentTarget) return;
    if (!interactive || !onOpen) return;
    if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
      keyboardEvent.preventDefault();
      onOpen(event);
    }
  }

  return (
    <article
      data-id={event.id || ''}
      data-trace={event.trace_id || ''}
      {...(interactive
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `Open trace for ${event.tool || type}`,
            onClick: () => onOpen?.(event),
            onKeyDown: handleKeyDown,
          }
        : {})}
      className={cn(
        'grid items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5',
        compact
          ? 'grid-cols-[32px_54px_minmax(0,1fr)_auto]'
          : 'grid-cols-[32px_50px_minmax(0,1fr)_auto] sm:grid-cols-[34px_58px_minmax(0,1fr)_auto_58px]',
        interactive &&
          'cursor-pointer transition-colors hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
      )}
    >
      <span className="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground">
        <Icon size={16} aria-hidden="true" />
      </span>
      <span
        title={fmtDateTime(event.created)}
        className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums"
      >
        {time}
      </span>
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[13px] leading-5 font-medium text-foreground">
            {event.tool || type}
          </span>
          {event.step ? (
            <span className="inline-flex shrink-0 items-center rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {event.step}
            </span>
          ) : null}
          {event.agent ? (
            <span className="hidden truncate text-[11px] text-muted-foreground min-[681px]:inline">
              {event.agent}
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
          {model ? (
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              {model}
            </span>
          ) : null}
          {event.pipeline ? <PipelineBadge kind={event.pipeline} /> : null}
          {event.baton_to ? (
            <span className="hidden shrink-0 items-center rounded-full bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-400 min-[681px]:inline-flex">
              429 → {event.baton_to}
            </span>
          ) : null}
          {detail ? (
            <span title={detail} className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {detail}
            </span>
          ) : null}
          {event.url ? (
            <a
              href={event.url}
              target="_blank"
              rel="noreferrer"
              title={event.url}
              onClick={(clickEvent) => clickEvent.stopPropagation()}
              className="hidden max-w-[170px] shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground min-[681px]:inline-flex"
            >
              <ExternalLink size={11} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{hostOf(event.url) || 'source'}</span>
            </a>
          ) : null}
        </div>
      </div>
      <Badge status={pillClass(event.status)} className="shrink-0 justify-center">
        {statusLabel(event.status)}
      </Badge>
      {compact ? null : (
        <span className="hidden text-right font-mono text-[11px] whitespace-nowrap text-muted-foreground tabular-nums sm:block">
          {fmtDuration(event.duration_ms)}
        </span>
      )}
    </article>
  );
}
