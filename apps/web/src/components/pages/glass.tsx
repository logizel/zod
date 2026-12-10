'use client';

// Machine Glass page (`/glass`) — React port of
// `apps/web/public/glass.html`: the agent reel plus the cursor-paginated
// machine-event feed with a trace waterfall drawer. Glass is manual (no
// `usePolling` interval): loads run on mount / filter change / Refresh /
// Load older / resume, report success/failure through the live-status
// context, and pause state is mirrored into it via `setPaused`.
//
// Parity notes:
// - The reel is a dead render path in vanilla (`slots` is never populated),
//   so it always renders the empty state with a `0 slots` pill.
// - Vanilla `prependLive` has no caller (no SSE/EventSource wiring exists in
//   `glass.html` or `shell.js`), so no live-prepend source is wired here
//   either; the pause accounting (`newWhilePaused`, summary text) and the
//   pure `countNewWhilePaused` helper are preserved regardless.
// - The vanilla 1s elapsed tick only updated reel `[data-elapsed]` labels;
//   the reel never renders slots, so the tick is dropped.

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Activity, Filter, Pause, Play, RefreshCw, Terminal } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { EventRow } from '@/components/shell/EventRow';
import { EmptyState, ErrorState, LoadingState } from '@/components/shell/StateViews';
import { ZodApi, type EventsParams } from '@/lib/api';
import { fmtDateTime, fmtDuration, fmtTime, pillClass, statusLabel } from '@/lib/format';
import { mergeEvents } from '@/lib/glass-merge';
import { useLiveStatus } from '@/lib/polling';
import { cn } from '@/lib/utils';
import type { MachineEventDto } from '@/handlers/machine';

type GlassFilters = {
  tool: string;
  status: string;
  provider: string;
  pipeline: string;
};

// Key order mirrors vanilla `currentFilters()` (drives summary filter bits).
const INITIAL_FILTERS: GlassFilters = { tool: '', status: '', provider: '', pipeline: '' };

// Static select options ported verbatim from `glass.html` markup.
const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'start', label: 'start' },
  { value: 'ok', label: 'ok' },
  { value: 'error', label: 'error' },
  { value: 'skip', label: 'skip' },
  { value: 'cooldown', label: 'cooldown' },
];

const PIPELINE_OPTIONS = [
  { value: '', label: 'All pipelines' },
  { value: 'events', label: 'events' },
  { value: 'jobs', label: 'jobs' },
  { value: 'loot', label: 'loot' },
  { value: 'local', label: 'local' },
  { value: 'social', label: 'social' },
];

/** Port of vanilla `buildParams`: limit 150 + non-empty filters + cursor. */
function buildParams(filters: GlassFilters, cursor?: string | null): EventsParams {
  const params: EventsParams = { limit: 150 };
  if (filters.tool) params.tool = filters.tool;
  if (filters.status) params.status = filters.status;
  if (filters.provider) params.provider = filters.provider;
  if (filters.pipeline) params.pipeline = filters.pipeline;
  if (cursor) params.cursor = cursor;
  return params;
}

/** Accumulate sorted unique option values from loaded rows (vanilla `collectOptions`). */
function accumulateOptions(
  previous: string[],
  rows: MachineEventDto[],
  key: 'tool' | 'provider',
): string[] {
  const merged = new Set(previous);
  for (const row of rows) {
    if (row[key]) merged.add(row[key]);
  }
  return [...merged].sort((a, b) => a.localeCompare(b));
}

function Panel({
  title,
  sub,
  action,
  children,
}: {
  title: string;
  sub: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-background p-4">
      <div className="mb-3.5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// Vanilla waterfall hex palette replaced with token classes: error rose,
// cooldown amber, else sky/violet neutral split by `event_type`.
function barColorClass(event: MachineEventDto): string {
  if (event.status === 'error') return 'bg-rose-400';
  if (event.status === 'cooldown') return 'bg-amber-400';
  const type = (event.event_type || '').toLowerCase();
  return type === 'llm' || type === 'orchestrator' ? 'bg-violet-400' : 'bg-sky-400';
}

function DrawerStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-lg bg-muted px-2.5 py-2.5">
      <strong className="block text-base font-semibold text-foreground tabular-nums">{value}</strong>
      <span className="text-[9px] font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
    </div>
  );
}

/** Port of vanilla `renderTrace`: stats + per-event waterfall bars. */
function TraceWaterfall({
  rowsInput,
  fallback,
}: {
  rowsInput: MachineEventDto[];
  fallback: MachineEventDto | null;
}) {
  const rows = rowsInput.length ? rowsInput : fallback ? [fallback] : [];
  if (!rows.length) {
    return <EmptyState title="No events in this trace" detail="The ring may have aged it out." />;
  }

  const sorted = [...rows].sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
  const finiteStarts = sorted
    .map((event) => Date.parse(event.created))
    .filter(Number.isFinite);
  const start = finiteStarts.length ? Math.min(...finiteStarts) : 0;
  const ends = sorted.map((event) => {
    const created = Date.parse(event.created);
    return Number.isFinite(created)
      ? created + (event.duration_ms ? Number(event.duration_ms) : 0)
      : start;
  });
  const end = Math.max(...ends, start + 1);
  const span = Math.max(end - start, 1);
  const errors = sorted.filter((event) => event.status === 'error').length;
  const totalDuration = sorted.reduce((sum, event) => sum + (Number(event.duration_ms) || 0), 0);

  return (
    <div>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <DrawerStat value={String(sorted.length)} label="calls" />
        <DrawerStat value={fmtDuration(span)} label="wall time" />
        <DrawerStat value={String(errors)} label="errors" />
      </div>
      <div className="flex flex-col gap-2.5">
        {sorted.map((event, index) => {
          const created = Date.parse(event.created);
          const left = Number.isFinite(created) ? ((created - start) / span) * 100 : 0;
          const clampedLeft = Math.min(left, 99);
          const hasDuration = event.duration_ms !== null && event.duration_ms !== undefined;
          const width = hasDuration ? Math.max((Number(event.duration_ms) / span) * 100, 1.5) : 0;
          const detail = event.detail || event.output_summary || event.input_summary || '';
          const model = [event.provider, event.model].filter(Boolean).join(' · ');
          return (
            <div key={event.id || index} className="grid grid-cols-[58px_minmax(0,1fr)] gap-2.5">
              <div className="pt-0.5 font-mono text-[9px] text-muted-foreground tabular-nums">
                {fmtTime(event.created)}
              </div>
              <div className="min-w-0">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[11px] font-semibold text-foreground">
                    {event.tool || event.event_type}
                  </span>
                  <span className="shrink-0 font-mono text-[9px] text-muted-foreground tabular-nums">
                    {hasDuration ? fmtDuration(event.duration_ms) : 'instant'}
                  </span>
                </div>
                <div className="relative h-[17px] overflow-hidden rounded bg-muted">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute top-[3px] bottom-[3px] min-w-1 opacity-90',
                      width ? 'rounded' : 'rounded-full',
                      barColorClass(event),
                    )}
                    style={{
                      left: `${clampedLeft.toFixed(2)}%`,
                      width: width
                        ? `${Math.min(width, Math.max(0, 100 - clampedLeft)).toFixed(2)}%`
                        : '5px',
                    }}
                  />
                </div>
                <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[9px] text-muted-foreground">
                  <Badge status={pillClass(event.status)} className="px-1.5 py-0 text-[9px]">
                    {statusLabel(event.status)}
                  </Badge>
                  {model ? <span className="truncate font-mono">{model}</span> : null}
                  {event.step ? (
                    <span className="inline-flex shrink-0 items-center rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {event.step}
                    </span>
                  ) : null}
                  {detail ? (
                    <span title={detail} className="min-w-0 flex-1 truncate">
                      {detail}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {totalDuration ? (
        <p className="mt-4 text-xs text-muted-foreground">
          Sum of reported call durations: {fmtDuration(totalDuration)}
        </p>
      ) : null}
    </div>
  );
}

type TraceBodyState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: MachineEventDto[]; fallback: MachineEventDto | null };

export function GlassPage() {
  const [events, setEvents] = useState<MachineEventDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [paused, setPaused] = useState(false);
  const [newWhilePaused, setNewWhilePaused] = useState(0);
  const [filters, setFilters] = useState<GlassFilters>(INITIAL_FILTERS);
  const [knownTools, setKnownTools] = useState<string[]>([]);
  const [knownProviders, setKnownProviders] = useState<string[]>([]);

  const [traceOpen, setTraceOpen] = useState(false);
  const [traceTitle, setTraceTitle] = useState('—');
  const [traceSub, setTraceSub] = useState('');
  const [traceBody, setTraceBody] = useState<TraceBodyState>({ kind: 'loading' });
  const [traceParam, setTraceParam] = useState<string | null>(null);

  const traceTokenRef = useRef(0);
  const activeTraceRef = useRef<string | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const traceOpenedRef = useRef(false);

  const { reportSuccess, reportFailure, setPaused: setLivePaused } = useLiveStatus();

  /** Port of vanilla `loadEvents(reset)`. */
  async function loadEvents(
    reset: boolean,
    activeFilters: GlassFilters,
    loadCursor?: string | null,
  ): Promise<void> {
    if (reset) {
      setLoading(true);
      setLoadError('');
      setCursor(null);
    }
    try {
      const data = await ZodApi.events(
        buildParams(activeFilters, reset ? null : (loadCursor ?? null)),
      );
      const rows = Array.isArray(data.events) ? data.events : [];
      setKnownTools((prev) => accumulateOptions(prev, rows, 'tool'));
      setKnownProviders((prev) => accumulateOptions(prev, rows, 'provider'));
      if (reset) {
        setEvents(rows);
        setNewWhilePaused(0);
      } else {
        // Paged loads keep every loaded row (no cap), deduped newest-first.
        setEvents((prev) => mergeEvents(prev, rows, Number.POSITIVE_INFINITY));
      }
      setCursor(data.nextCursor || null);
      setLoading(false);
      setLoadError('');
      setLoadedOnce(true);
      reportSuccess();
    } catch (error) {
      setLoading(false);
      setLoadError(error instanceof Error ? error.message : String(error));
      setLoadedOnce(true);
      reportFailure();
    }
  }

  // Initial load.
  useEffect(() => {
    void loadEvents(true, INITIAL_FILTERS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Port of vanilla `openTrace`. */
  async function openTrace(traceId: string, fallbackEvent: MachineEventDto | null): Promise<void> {
    const token = ++traceTokenRef.current;
    activeTraceRef.current = traceId || null;
    const activeElement = document.activeElement;
    lastFocusRef.current = activeElement instanceof HTMLElement ? activeElement : null;

    setTraceTitle(traceId || fallbackEvent?.tool || 'Single event');
    setTraceSub(
      fallbackEvent
        ? [fallbackEvent.agent, fmtDateTime(fallbackEvent.created)].filter(Boolean).join(' · ')
        : 'Reconstructing tool calls for this trace…',
    );
    setTraceBody({ kind: 'loading' });
    setTraceOpen(true);

    if (!traceId) {
      setTraceBody({
        kind: 'ready',
        rows: fallbackEvent ? [fallbackEvent] : [],
        fallback: fallbackEvent,
      });
      return;
    }
    try {
      const data = await ZodApi.events({ trace_id: traceId, limit: 200 });
      if (token !== traceTokenRef.current || activeTraceRef.current !== traceId) return;
      const rows = Array.isArray(data.events) ? data.events : [];
      const first = rows[rows.length - 1] || fallbackEvent;
      if (first) {
        setTraceSub([first.agent, fmtDateTime(first.created)].filter(Boolean).join(' · '));
      }
      setTraceBody({ kind: 'ready', rows, fallback: fallbackEvent });
    } catch (error) {
      if (token !== traceTokenRef.current) return;
      setTraceBody({
        kind: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  function handleTraceOpenChange(open: boolean): void {
    if (!open) {
      traceTokenRef.current += 1;
      activeTraceRef.current = null;
    }
    setTraceOpen(open);
  }

  // `?trace=` deep link: read once on mount, then open after the first load
  // lands (port of the vanilla 700ms timeout, keyed on `events`).
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('trace');
    if (param) setTraceParam(param);
  }, []);

  useEffect(() => {
    if (!traceParam || traceOpenedRef.current) return;
    const timer = setTimeout(() => {
      traceOpenedRef.current = true;
      void openTrace(traceParam, events.find((event) => event.trace_id === traceParam) || null);
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, traceParam]);

  function handleFilterChange(key: keyof GlassFilters) {
    return (changeEvent: ChangeEvent<HTMLSelectElement>): void => {
      const next = { ...filters, [key]: changeEvent.target.value };
      setFilters(next);
      void loadEvents(true, next);
    };
  }

  function handlePauseToggle(): void {
    const next = !paused;
    setPaused(next);
    setLivePaused(next);
    if (!next) void loadEvents(true, filters);
  }

  const hasFilters = Boolean(filters.tool || filters.status || filters.provider || filters.pipeline);

  // Port of `renderSummary`.
  const filterBits = (Object.entries(filters) as Array<[keyof GlassFilters, string]>)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}: ${value}`);
  const summaryBits = [`${events.length} ${events.length === 1 ? 'event' : 'events'}`];
  if (filterBits.length) summaryBits.push(filterBits.join(' · '));
  if (paused) summaryBits.push(`paused${newWhilePaused ? ` · ${newWhilePaused} new` : ''}`);
  const summaryText =
    !loadedOnce && loading ? 'Loading the machine event ring…' : summaryBits.join(' — ');

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <Panel
        title="Agent reel"
        sub="What each model is doing right now — tool, step, elapsed time."
        action={
          <Badge variant="outline" className="shrink-0 rounded-full tabular-nums">
            0 slots
          </Badge>
        }
      >
        <EmptyState
          title="Waiting for an active worker"
          detail="The reel fills as scout, auditor, and router slots report in."
          icon={Activity}
        />
      </Panel>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-tool" className="text-xs font-medium text-muted-foreground">
              Tool
            </label>
            <NativeSelect
              id="f-tool"
              className="w-full"
              value={filters.tool}
              onChange={handleFilterChange('tool')}
            >
              <option value="">All tools</option>
              {knownTools.map((tool) => (
                <option key={tool} value={tool}>
                  {tool}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-status" className="text-xs font-medium text-muted-foreground">
              Status
            </label>
            <NativeSelect
              id="f-status"
              className="w-full"
              value={filters.status}
              onChange={handleFilterChange('status')}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-provider" className="text-xs font-medium text-muted-foreground">
              Provider
            </label>
            <NativeSelect
              id="f-provider"
              className="w-full"
              value={filters.provider}
              onChange={handleFilterChange('provider')}
            >
              <option value="">All providers</option>
              {knownProviders.map((provider) => (
                <option key={provider} value={provider}>
                  {provider}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-pipeline" className="text-xs font-medium text-muted-foreground">
              Pipeline
            </label>
            <NativeSelect
              id="f-pipeline"
              className="w-full"
              value={filters.pipeline}
              onChange={handleFilterChange('pipeline')}
            >
              {PIPELINE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handlePauseToggle}
            className={paused ? 'bg-accent text-accent-foreground hover:bg-accent/80' : undefined}
          >
            {paused ? (
              <Play size={13} aria-hidden="true" />
            ) : (
              <Pause size={13} aria-hidden="true" />
            )}
            {paused ? 'Resume' : 'Pause'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void loadEvents(true, filters)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <Panel
        title="Tool calls"
        sub={summaryText}
        action={
          <Badge status={paused ? 'skip' : 'ok'} className="shrink-0 rounded-full">
            {paused ? 'paused' : 'live'}
          </Badge>
        }
      >
        {loading ? (
          <LoadingState label="Loading the event ring…" />
        ) : loadError ? (
          <ErrorState title="Machine events unavailable" detail={loadError} />
        ) : !events.length ? (
          hasFilters ? (
            <EmptyState
              title="No matching calls"
              detail="Loosen a filter or resume live."
              icon={Filter}
            />
          ) : (
            <EmptyState
              title="The ring is empty"
              detail="No machine events in the last 24 hours."
              icon={Terminal}
            />
          )
        ) : (
          <div className="flex flex-col gap-2">
            {events.map((event) => (
              <EventRow
                key={event.id || `${event.created}-${event.tool}`}
                event={event}
                interactive
                onOpen={(opened) => void openTrace(opened.trace_id || '', opened)}
              />
            ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-3 pt-3.5">
          <span className="text-xs text-muted-foreground">
            Click a row to open its trace waterfall.
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!cursor || Boolean(loadError)}
            onClick={() => void loadEvents(false, filters, cursor)}
          >
            Load older
          </Button>
        </div>
      </Panel>

      <Sheet open={traceOpen} onOpenChange={handleTraceOpenChange}>
        <SheetContent
          side="right"
          aria-label="Trace waterfall"
          className="flex w-[min(540px,94vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
          onCloseAutoFocus={(focusEvent) => {
            focusEvent.preventDefault();
            const target = lastFocusRef.current;
            if (target && typeof target.focus === 'function') target.focus();
          }}
        >
          <div className="border-b border-border px-5 pt-[18px] pr-12 pb-3.5">
            <div className="text-[9px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
              Trace
            </div>
            <SheetTitle className="mt-1 text-base font-semibold break-all">{traceTitle}</SheetTitle>
            <SheetDescription className="mt-1 text-[11px]">{traceSub}</SheetDescription>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-6">
            {traceBody.kind === 'loading' ? (
              <LoadingState label="Loading trace…" />
            ) : traceBody.kind === 'error' ? (
              <ErrorState title="Trace unavailable" detail={traceBody.message} />
            ) : (
              <TraceWaterfall rowsInput={traceBody.rows} fallback={traceBody.fallback} />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
