'use client';

// Pool Health page (`/pools`) — React port of `apps/web/public/pools.html`:
// poll `ZodApi.pools()` every 10s, stat strip from vanilla `renderStats`,
// and one Beautiful UI task row per provider × model bucket (state pill,
// expandable metrics). A 1s local tick (`now`) drives the cooldown
// countdown (`cooldown {ceil}s`, `ready` once it passes) — parity with
// vanilla `updateCountdowns`, which only rewrote the cooldown label
// text; the label survives verbatim as a detail row. Errors are
// rethrown after recording them so `usePolling` reports failure to the
// live pill; the error state replaces only the stats area while no data
// has loaded yet (vanilla leaves the list empty in that case).

import { useEffect, useState, type ReactNode } from 'react';
import { Activity, AlertTriangle, Clock, Layers, Zap } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import {
  TaskRows,
  type TaskDetail,
  type TaskRow,
} from '@/components/beautiful-ui/task-rows';
import { EmptyState, ErrorState, LoadingState } from '@/components/shell/StateViews';
import { StatStrip } from '@/components/shell/StatStrip';
import { ZodApi } from '@/lib/api';
import { fmtDuration, fmtNumber, statusLabel, timeAgo } from '@/lib/format';
import { usePolling } from '@/lib/polling';
import type { PoolCard, PoolsResponse } from '@/handlers/pools';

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

/**
 * Cooldown countdown label (port of vanilla `updateCountdowns`):
 * `cooldown {ceil(seconds)}s` while future, `ready` once the cooldown
 * has passed, `null` when the bucket is not cooling (no countdown
 * rendered).
 */
function cooldownLabel(pool: PoolCard, nowMs: number): string | null {
  if (pool.state !== '60s-COOLDOWN' || !pool.cooldownUntil) return null;
  const until = Date.parse(pool.cooldownUntil);
  if (!Number.isFinite(until)) return null;
  const left = until - nowMs;
  if (left <= 0) return 'ready';
  return `cooldown ${Math.ceil(left / 1000)}s`;
}

/**
 * `PoolCard → TaskRow` adapter for the task-rows list: label is
 * `provider · model`, amount is today's calls, status maps
 * READY→completed / ACTIVE→running / 60s-COOLDOWN→sequence /
 * DAILY-CAP→failed (visual only — the pill text stays the handler
 * state label via `labels` in `PoolsPage`), and the expandable
 * details carry errors/cooldowns today, the last tool + duration,
 * last call, daily-cap remaining, and the `cooldownLabel` text
 * verbatim as its own detail row.
 */
function poolToTaskRow(pool: PoolCard, nowMs: number): TaskRow {
  const cooldown = cooldownLabel(pool, nowMs);
  const details: TaskDetail[] = [
    { label: 'Errors today', meta: fmtNumber(pool.errorsToday) },
    { label: 'Cooldowns today', meta: fmtNumber(pool.cooldownsToday) },
    {
      label: 'Last tool',
      meta: `${pool.lastTool || 'idle'}${
        pool.lastDurationMs !== null && pool.lastDurationMs !== undefined
          ? ` · ${fmtDuration(pool.lastDurationMs)}`
          : ''
      }`,
    },
    ...(cooldown ? [{ label: cooldown }] : []),
    {
      label: 'Last call',
      meta: pool.lastCallAt ? timeAgo(pool.lastCallAt) : 'no calls yet',
    },
    ...(pool.dailyCapRemaining !== null && pool.dailyCapRemaining !== undefined
      ? [
          {
            label: 'Daily cap left',
            meta: fmtNumber(pool.dailyCapRemaining),
          } satisfies TaskDetail,
        ]
      : []),
  ];

  return {
    key: `${pool.provider}:${pool.model}`,
    label: `${pool.provider} · ${pool.model}`,
    amount: `${fmtNumber(pool.callsToday)} calls`,
    status:
      pool.state === 'READY'
        ? 'completed'
        : pool.state === 'ACTIVE'
          ? 'running'
          : pool.state === '60s-COOLDOWN'
            ? 'sequence'
            : 'failed',
    details,
  };
}

export function PoolsPage() {
  const [data, setData] = useState<PoolsResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  async function refresh(): Promise<void> {
    try {
      const body = await ZodApi.pools();
      setData(body);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      // Rethrow so `usePolling` reports the failure to the live pill.
      throw error;
    }
  }

  usePolling(refresh, 10_000);

  // 1s local tick for the cooldown countdown labels (vanilla
  // `setInterval(updateCountdowns, 1000)`).
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const pools = Array.isArray(data?.pools) ? data.pools : [];
  const active = pools.filter((pool) => pool.state === 'ACTIVE').length;
  const cooling = pools.filter((pool) => pool.state === '60s-COOLDOWN').length;
  const capped = pools.filter((pool) => pool.state === 'DAILY-CAP').length;
  const calls = pools.reduce((sum, pool) => sum + Number(pool.callsToday || 0), 0);
  const errors = pools.reduce((sum, pool) => sum + Number(pool.errorsToday || 0), 0);

  const statItems = [
    {
      icon: Layers,
      value: fmtNumber(pools.length),
      label: 'Buckets',
      sub: 'provider × model',
      note: 'free tier',
    },
    {
      icon: Activity,
      value: fmtNumber(active),
      label: 'Active',
      sub: 'reported active now',
      note: 'live',
    },
    {
      icon: Clock,
      value: fmtNumber(cooling),
      label: 'Cooling',
      sub: '60-second 429 cooldown',
      note: '429',
    },
    {
      icon: AlertTriangle,
      value: fmtNumber(errors),
      label: 'Errors today',
      sub: 'failed attempts',
      note: 'today',
    },
    {
      icon: Zap,
      value: fmtNumber(calls),
      label: 'Calls today',
      sub: 'all reported attempts',
      note: '24h',
    },
  ];

  return (
    <div className="space-y-4 p-4 sm:p-5">
      {!data && !loadError ? (
        <LoadingState label="Reading bucket state…" />
      ) : loadError && !data ? (
        <ErrorState title="Pool health unavailable" detail={loadError} />
      ) : (
        <>
          <StatStrip items={statItems} />
          {capped > 0 ? (
            <p className="text-xs text-muted-foreground">
              {fmtNumber(capped)} bucket{capped === 1 ? '' : 's'} hit the daily cap.
            </p>
          ) : null}
        </>
      )}

      <Panel
        title="Provider × model buckets"
        sub="State, cooldown countdown, and today’s free-tier usage."
        action={
          <Badge variant="outline" className="shrink-0 rounded-full tabular-nums">
            {pools.length} {pools.length === 1 ? 'bucket' : 'buckets'}
          </Badge>
        }
      >
        {!data ? (
          loadError ? null : (
            <LoadingState label="Reading bucket state…" />
          )
        ) : pools.length ? (
          <TaskRows
            variant="List"
            rows={pools.map((pool) => poolToTaskRow(pool, nowMs))}
            labels={{
              completed: statusLabel('READY'),
              running: statusLabel('ACTIVE'),
              paused: statusLabel('60s-COOLDOWN'),
              failed: statusLabel('DAILY-CAP'),
            }}
          />
        ) : (
          <EmptyState
            title="No model buckets yet"
            detail="Bucket states appear after the first audit attempt."
            icon={Layers}
          />
        )}
      </Panel>
    </div>
  );
}
