'use client';

// Sources page (`/sources`) — React port of `apps/web/public/sources.html`:
// poll `ZodApi.sources()` every 30s with a manual Refresh button, stat
// strip from vanilla `renderStats`, kind/health filters (`visibleSources`
// over `healthOf`), and the adapters table over `SourceCard` with the
// vanilla columns exactly (Source, Kind, Last poll, Last target, Status,
// Duration, Candidates, Runs / failures today, Last error — no fetch-mode
// field exists on `SourceCard`). Errors are rethrown after recording them
// so `usePolling` reports failure to the live pill; a failed refresh with
// data already loaded keeps the last snapshot and the toolbar label reads
// `Last refresh failed` (vanilla `refresh` catch).

import { useState, type ChangeEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Check,
  Clock,
  DollarSign,
  Globe,
  RefreshCw,
  Route,
  Server,
  type LucideIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ErrorState, LoadingState } from '@/components/shell/StateViews';
import { StatStrip } from '@/components/shell/StatStrip';
import { ZodApi } from '@/lib/api';
import { fmtDateTime, fmtDuration, fmtNumber, fmtTime, pillClass, timeAgo } from '@/lib/format';
import { useLiveStatus, usePolling } from '@/lib/polling';
import { cn } from '@/lib/utils';
import type { SourceCard, SourcesResponse } from '@/handlers/sources';

type SourceHealth = 'ok' | 'error' | 'idle';

// Lucide equivalents of vanilla `KIND_ICONS` (sources/boards/dollar/route/
// activity/server) for the inline source icon squares.
const KIND_ICONS: Record<string, LucideIcon> = {
  portal: Globe,
  jobs: Briefcase,
  loot: DollarSign,
  local: Route,
  social: Activity,
  other: Server,
};

// Static filter options ported verbatim from `sources.html` markup.
const KIND_OPTIONS = [
  { value: '', label: 'All kinds' },
  { value: 'portal', label: 'portal' },
  { value: 'jobs', label: 'jobs' },
  { value: 'loot', label: 'loot' },
  { value: 'local', label: 'local' },
  { value: 'social', label: 'social' },
  { value: 'other', label: 'other' },
];

const HEALTH_OPTIONS = [
  { value: '', label: 'All states' },
  { value: 'ok', label: 'ok' },
  { value: 'error', label: 'error' },
  { value: 'idle', label: 'idle' },
];

/** Port of vanilla `healthOf`. */
function healthOf(source: SourceCard): SourceHealth {
  if (!source.lastStatus) return 'idle';
  return source.lastStatus === 'ok' ? 'ok' : 'error';
}

/** Port of vanilla `shortUrl`: middle-elide long targets. */
function shortUrl(value: string): string {
  const text = String(value || '');
  if (text.length <= 52) return text;
  return text.slice(0, 24) + '…' + text.slice(-24);
}

/** Port of vanilla/flow `safeUrl`: only http:/https: URLs survive as links. */
function safeUrl(url: string): string {
  try {
    const parsed = new URL(String(url));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

const MUTED_CELL_CLASS = 'text-muted-foreground';

export function SourcesPage() {
  const [data, setData] = useState<SourcesResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const [kindFilter, setKindFilter] = useState('');
  const [healthFilter, setHealthFilter] = useState('');
  const { reportSuccess, reportFailure } = useLiveStatus();

  async function refresh(): Promise<void> {
    try {
      const body = await ZodApi.sources();
      setData(body);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      // Rethrow so `usePolling` reports the failure to the live pill.
      throw error;
    }
  }

  usePolling(refresh, 30_000);

  function handleManualRefresh() {
    void (async () => {
      try {
        await refresh();
        reportSuccess();
      } catch {
        reportFailure();
      }
    })();
  }

  function handleKindChange(changeEvent: ChangeEvent<HTMLSelectElement>): void {
    setKindFilter(changeEvent.target.value);
  }

  function handleHealthChange(changeEvent: ChangeEvent<HTMLSelectElement>): void {
    setHealthFilter(changeEvent.target.value);
  }

  const sources = Array.isArray(data?.sources) ? data.sources : [];

  // Port of vanilla `visibleSources` (kind + derived-health filters).
  const visible = sources.filter((source) => {
    if (kindFilter && source.kind !== kindFilter) return false;
    if (healthFilter && healthOf(source) !== healthFilter) return false;
    return true;
  });

  const healthy = sources.filter((source) => healthOf(source) === 'ok').length;
  const failing = sources.filter((source) => healthOf(source) === 'error').length;
  const idle = sources.filter((source) => healthOf(source) === 'idle').length;
  const runs = sources.reduce((sum, source) => sum + Number(source.runsToday || 0), 0);
  const failures = sources.reduce((sum, source) => sum + Number(source.failuresToday || 0), 0);

  const statItems = [
    {
      icon: Server,
      value: fmtNumber(sources.length),
      label: 'Adapters',
      sub: 'known sources and discovered jobs',
      note: 'all',
    },
    {
      icon: Check,
      value: fmtNumber(healthy),
      label: 'Healthy',
      sub: 'last poll succeeded',
      note: 'ok',
    },
    {
      icon: AlertTriangle,
      value: fmtNumber(failing),
      label: 'Failing',
      sub: 'last poll returned an error',
      note: 'error',
    },
    {
      icon: Clock,
      value: fmtNumber(idle),
      label: 'Idle',
      sub: 'no poll in the 24h ring',
      note: 'idle',
    },
    {
      icon: RefreshCw,
      value: fmtNumber(runs),
      label: 'Runs today',
      sub: `${fmtNumber(failures)} failure${failures === 1 ? '' : 's'}`,
      note: 'today',
    },
  ];

  const updatedLabel = loadError
    ? 'Last refresh failed'
    : data
      ? `Updated ${fmtTime(new Date(data.ts || Date.now()).toISOString())}`
      : 'Waiting for adapter health…';

  const tableSub =
    data && visible.length
      ? `${visible.length} of ${sources.length} adapters · latest scheduler tick + last fetch target per source`
      : 'Last poll, candidates found, and the last error per source.';

  return (
    <div className="space-y-4 p-4 sm:p-5">
      {!data && !loadError ? (
        <LoadingState label="Reading adapter health…" />
      ) : loadError && !data ? (
        <ErrorState title="Source health unavailable" detail={loadError} />
      ) : (
        <StatStrip items={statItems} />
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-kind" className="text-xs font-medium text-muted-foreground">
              Kind
            </label>
            <NativeSelect
              id="f-kind"
              className="w-full"
              value={kindFilter}
              onChange={handleKindChange}
            >
              {KIND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-health" className="text-xs font-medium text-muted-foreground">
              Health
            </label>
            <NativeSelect
              id="f-health"
              className="w-full"
              value={healthFilter}
              onChange={handleHealthChange}
            >
              {HEALTH_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{updatedLabel}</span>
          <span className="text-xs text-muted-foreground">Refreshes every 30 s</span>
          <Button type="button" variant="ghost" size="sm" onClick={handleManualRefresh}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <section className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">Adapters</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{tableSub}</p>
          </div>
          <Badge variant="outline" className="shrink-0 rounded-full tabular-nums">
            {visible.length} {visible.length === 1 ? 'source' : 'sources'}
          </Badge>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Source</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead>Last poll</TableHead>
              <TableHead>Last target</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Duration</TableHead>
              <TableHead className="text-right">Candidates</TableHead>
              <TableHead className="text-right">Runs / failures today</TableHead>
              <TableHead>Last error</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!data && !loadError ? (
              <TableRow>
                <TableCell colSpan={9} className="py-7 text-center text-muted-foreground">
                  Reading adapter health…
                </TableCell>
              </TableRow>
            ) : !data && loadError ? (
              <TableRow>
                <TableCell colSpan={9} className="py-7 text-center text-muted-foreground">
                  Could not load adapters: {loadError}
                </TableCell>
              </TableRow>
            ) : !visible.length ? (
              <TableRow>
                <TableCell colSpan={9} className="py-7 text-center text-muted-foreground">
                  No adapters match this filter.
                </TableCell>
              </TableRow>
            ) : (
              visible.map((source) => {
                const health = healthOf(source);
                const kind = String(source.kind || 'other');
                const KindIcon = KIND_ICONS[kind] || Server;
                const targetUrl = source.lastTarget ? safeUrl(source.lastTarget) : '';
                return (
                  <TableRow key={source.name}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] border border-border text-muted-foreground">
                          <KindIcon size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-foreground">
                            {source.label || source.name}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            {source.name}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className="shrink-0 rounded-full border-border bg-muted text-[10px] font-semibold tracking-wider text-muted-foreground uppercase"
                      >
                        {kind}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {source.lastAt ? (
                        <span
                          title={fmtDateTime(source.lastAt)}
                          className="whitespace-nowrap text-muted-foreground"
                        >
                          {timeAgo(source.lastAt)}
                        </span>
                      ) : (
                        <span className={MUTED_CELL_CLASS}>never</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {source.lastTarget ? (
                        targetUrl ? (
                          <a
                            href={targetUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={source.lastTarget}
                            className="inline-block max-w-[280px] truncate align-middle font-mono text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            {shortUrl(source.lastTarget)}
                          </a>
                        ) : (
                          <span
                            title={source.lastTarget}
                            className="inline-block max-w-[280px] truncate align-middle font-mono text-xs text-muted-foreground"
                          >
                            {shortUrl(source.lastTarget)}
                          </span>
                        )
                      ) : (
                        <span className={MUTED_CELL_CLASS}>—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge status={pillClass(health)} className="shrink-0 rounded-full">
                        {health}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {source.durationMs === null || source.durationMs === undefined ? (
                        <span className={MUTED_CELL_CLASS}>—</span>
                      ) : (
                        fmtDuration(source.durationMs)
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {source.candidates === null || source.candidates === undefined
                        ? '—'
                        : fmtNumber(source.candidates)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {fmtNumber(source.runsToday || 0)} /{' '}
                      <span className={cn(source.failuresToday ? 'text-rose-400' : undefined)}>
                        {fmtNumber(source.failuresToday || 0)}
                      </span>
                    </TableCell>
                    <TableCell>
                      {source.error ? (
                        <span
                          title={source.error}
                          className="block max-w-[260px] truncate text-rose-400"
                        >
                          {source.error}
                        </span>
                      ) : (
                        <span className={MUTED_CELL_CLASS}>—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
