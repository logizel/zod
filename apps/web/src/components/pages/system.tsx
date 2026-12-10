'use client';

// System page (`/system`) — React port of `apps/web/public/system.html`:
// poll `ZodApi.system()` every 5s with a manual Refresh button, stat strip
// from vanilla `renderStats`, three metric cards ported field-for-field
// from vanilla `renderCards` (Runtime: Node/Uptime/RSS/Heap used/Bind;
// SSE stream: Viewers/Last upstream event/Delta cadence/Heartbeat/Stale
// banner; Retention & GC: Last success/Age/Retained events/Latest
// event/Hot window), and the Scheduler jobs table from `renderJobs`
// (name, status badge, last run, duration, detail — newest first).
// Errors are rethrown after recording them so `usePolling` reports
// failure to the live pill; a failed refresh with data already loaded
// keeps the last snapshot and the toolbar label reads
// `Last refresh failed` (vanilla `refresh` catch).

import { useState, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Database,
  RefreshCw,
  Server,
  Shield,
  Sparkles,
  Terminal,
  Zap,
  type LucideIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import {
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  fmtTime,
  pillClass,
  statusLabel,
  timeAgo,
} from '@/lib/format';
import { useLiveStatus, usePolling } from '@/lib/polling';
import type { SystemResponse } from '@/handlers/system';

type Metric = {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
};

const MUTED_CELL_CLASS = 'text-muted-foreground';

function MonoValue({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[10.5px]">{children}</span>;
}

function MetricRow({ metric }: { metric: Metric }) {
  const Icon = metric.icon;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border pb-[9px] text-[11px] last:border-b-0 last:pb-0">
      <span className="flex items-center gap-[7px] text-muted-foreground">
        <Icon size={14} aria-hidden="true" />
        {metric.label}
      </span>
      <span className="text-right font-semibold text-foreground tabular-nums">{metric.value}</span>
    </div>
  );
}

function MetricPanel({
  title,
  sub,
  icon: Icon,
  loadingLabel,
  hasError,
  children,
}: {
  title: string;
  sub: string;
  icon: LucideIcon;
  loadingLabel: string;
  hasError: boolean;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-background p-4">
      <div className="mb-3.5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
        </div>
        <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[11px] border border-border text-muted-foreground">
          <Icon size={17} aria-hidden="true" />
        </span>
      </div>
      {children === null ? (
        hasError ? null : <LoadingState label={loadingLabel} />
      ) : (
        <div className="flex flex-col gap-[9px]">{children}</div>
      )}
    </section>
  );
}

export function SystemPage() {
  const [data, setData] = useState<SystemResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const { reportSuccess, reportFailure } = useLiveStatus();

  async function refresh(): Promise<void> {
    try {
      const body = await ZodApi.system();
      setData(body);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      // Rethrow so `usePolling` reports the failure to the live pill.
      throw error;
    }
  }

  usePolling(refresh, 5_000);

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

  // Port of vanilla `renderJobs` ordering: newest tick first.
  const jobs = (Array.isArray(data?.jobs) ? data.jobs.slice() : []).sort(
    (a, b) => (Date.parse(b.lastAt) || 0) - (Date.parse(a.lastAt) || 0),
  );

  const gcAge = data?.gc?.ageMs ?? null;
  const sseLastEventAgeMs = data?.sse?.lastEventAgeMs ?? null;

  const statItems = data
    ? [
        {
          icon: Clock,
          value: fmtDuration((data.uptimeSec || 0) * 1000),
          label: 'Uptime',
          sub: 'dashboard-server process',
          note: 'runtime',
        },
        {
          icon: Server,
          value: fmtNumber(data.memory ? data.memory.rssMb : 0) + ' MB',
          label: 'Memory RSS',
          sub: 'heap ' + fmtNumber(data.memory ? data.memory.heapUsedMb : 0) + ' MB',
          note: 'process',
        },
        {
          icon: Database,
          value: fmtNumber(data.events ? data.events.retained : 0),
          label: 'Events retained',
          sub:
            data.events && data.events.latestAt
              ? 'latest ' + timeAgo(data.events.latestAt)
              : 'ring is empty',
          note: '24h ring',
        },
        {
          icon: Activity,
          value:
            fmtNumber(data.sse ? data.sse.viewers : 0) +
            ' / ' +
            fmtNumber(data.sse ? data.sse.capacity : 0),
          label: 'SSE viewers',
          sub:
            sseLastEventAgeMs !== null
              ? 'last event ' + fmtDuration(sseLastEventAgeMs) + ' ago'
              : 'no upstream event yet',
          note: 'live',
        },
        {
          icon: RefreshCw,
          value: gcAge === null ? '—' : fmtDuration(gcAge),
          label: 'GC age',
          sub:
            data.gc && data.gc.lastSuccessMs
              ? fmtDateTime(new Date(data.gc.lastSuccessMs).toISOString())
              : 'no success marker yet',
          note: 'midnight',
        },
      ]
    : [];

  // Port of vanilla `renderCards`, field labels exactly as vanilla.
  const runtimeMetrics: Metric[] | null = data
    ? [
        {
          label: 'Node',
          value: <MonoValue>{data.node || '—'}</MonoValue>,
          icon: Terminal,
        },
        {
          label: 'Uptime',
          value: fmtDuration((data.uptimeSec || 0) * 1000),
          icon: Clock,
        },
        {
          label: 'RSS',
          value: fmtNumber(data.memory ? data.memory.rssMb : 0) + ' MB',
          icon: Server,
        },
        {
          label: 'Heap used',
          value: fmtNumber(data.memory ? data.memory.heapUsedMb : 0) + ' MB',
          icon: Database,
        },
        {
          label: 'Bind',
          value: <MonoValue>127.0.0.1:3000</MonoValue>,
          icon: Shield,
        },
      ]
    : null;

  const streamMetrics: Metric[] | null = data
    ? [
        {
          label: 'Viewers',
          value:
            fmtNumber(data.sse ? data.sse.viewers : 0) +
            ' / ' +
            fmtNumber(data.sse ? data.sse.capacity : 0),
          icon: Activity,
        },
        {
          label: 'Last upstream event',
          value: sseLastEventAgeMs !== null ? fmtDuration(sseLastEventAgeMs) + ' ago' : '—',
          icon: Clock,
        },
        {
          label: 'Delta cadence',
          value: <MonoValue>2 s</MonoValue>,
          icon: Zap,
        },
        {
          label: 'Heartbeat',
          value: <MonoValue>15 s</MonoValue>,
          icon: Sparkles,
        },
        {
          label: 'Stale banner',
          value: <MonoValue>90 s</MonoValue>,
          icon: AlertTriangle,
        },
      ]
    : null;

  const gcMetrics: Metric[] | null = data
    ? [
        {
          label: 'Last success',
          value:
            data.gc && data.gc.lastSuccessMs
              ? fmtDateTime(new Date(data.gc.lastSuccessMs).toISOString())
              : '—',
          icon: Check,
        },
        {
          label: 'Age',
          value: gcAge !== null ? fmtDuration(gcAge) : '—',
          icon: Clock,
        },
        {
          label: 'Retained events',
          value: fmtNumber(data.events ? data.events.retained : 0),
          icon: Database,
        },
        {
          label: 'Latest event',
          value: data.events && data.events.latestAt ? timeAgo(data.events.latestAt) : '—',
          icon: Activity,
        },
        {
          label: 'Hot window',
          value: <MonoValue>24 h</MonoValue>,
          icon: RefreshCw,
        },
      ]
    : null;

  const updatedLabel = loadError
    ? 'Last refresh failed'
    : data
      ? `Snapshot ${fmtTime(new Date(data.ts || Date.now()).toISOString())} IST`
      : 'Waiting for a system snapshot…';

  const jobsSub = !data
    ? 'Latest tick per job, from the machine event ring.'
    : !jobs.length
      ? 'Scheduler events appear after the first job runs.'
      : `${jobs.length} jobs · latest tick per job`;

  function renderMetrics(metrics: Metric[] | null): ReactNode {
    if (!metrics) return null;
    return metrics.map((metric) => <MetricRow key={metric.label} metric={metric} />);
  }

  return (
    <div className="space-y-4 p-4 sm:p-5">
      {!data && !loadError ? (
        <LoadingState label="Reading system state…" />
      ) : loadError && !data ? (
        <ErrorState title="System snapshot unavailable" detail={loadError} />
      ) : (
        <StatStrip items={statItems} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">{updatedLabel}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Refreshes every 5 s</span>
          <Button type="button" variant="ghost" size="sm" onClick={handleManualRefresh}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MetricPanel
          title="Runtime"
          sub="This dashboard-server process."
          icon={Server}
          loadingLabel="Reading runtime…"
          hasError={Boolean(loadError && !data)}
        >
          {renderMetrics(runtimeMetrics)}
        </MetricPanel>

        <MetricPanel
          title="SSE stream"
          sub="One upstream fan-out, capped viewers."
          icon={Activity}
          loadingLabel="Reading stream state…"
          hasError={Boolean(loadError && !data)}
        >
          {renderMetrics(streamMetrics)}
        </MetricPanel>

        <MetricPanel
          title="Retention & GC"
          sub="24-hour hot ring, midnight cleanup."
          icon={Database}
          loadingLabel="Reading retention state…"
          hasError={Boolean(loadError && !data)}
        >
          {renderMetrics(gcMetrics)}
        </MetricPanel>
      </div>

      <section className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">Scheduler jobs</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{jobsSub}</p>
          </div>
          <Badge variant="outline" className="shrink-0 rounded-full tabular-nums">
            {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
          </Badge>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Job</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Last run</TableHead>
              <TableHead className="text-right">Duration</TableHead>
              <TableHead>Detail</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!data && !loadError ? (
              <TableRow>
                <TableCell colSpan={5} className="py-7 text-center text-muted-foreground">
                  Reading scheduler jobs…
                </TableCell>
              </TableRow>
            ) : !data && loadError ? (
              <TableRow>
                <TableCell colSpan={5} className="py-7 text-center text-muted-foreground">
                  Could not load system state: {loadError}
                </TableCell>
              </TableRow>
            ) : !jobs.length ? (
              <TableRow>
                <TableCell colSpan={5} className="py-7 text-center text-muted-foreground">
                  No scheduler ticks in the event ring yet.
                </TableCell>
              </TableRow>
            ) : (
              jobs.map((job) => (
                <TableRow key={job.name}>
                  <TableCell>
                    <div className="font-mono text-sm font-semibold text-foreground">{job.name}</div>
                  </TableCell>
                  <TableCell>
                    <Badge status={pillClass(job.lastStatus)} className="shrink-0 rounded-full">
                      {statusLabel(job.lastStatus)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <span
                      title={fmtDateTime(job.lastAt)}
                      className="whitespace-nowrap text-muted-foreground"
                    >
                      {timeAgo(job.lastAt)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {job.durationMs === null || job.durationMs === undefined ? (
                      <span className={MUTED_CELL_CLASS}>—</span>
                    ) : (
                      fmtDuration(job.durationMs)
                    )}
                  </TableCell>
                  <TableCell>
                    {job.detail ? (
                      <span
                        title={job.detail}
                        className="block max-w-[340px] truncate text-[10px] text-muted-foreground"
                      >
                        {job.detail}
                      </span>
                    ) : (
                      <span className={MUTED_CELL_CLASS}>—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
