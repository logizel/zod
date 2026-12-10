'use client';

// Pool Health page (`/pools`) — React port of `apps/web/public/pools.html`:
// poll `ZodApi.pools()` every 10s, stat strip from vanilla `renderStats`,
// and a grid of provider × model bucket cards from `renderPools`. A 1s
// local tick (`now`) drives the cooldown countdown (remaining `m:ss`,
// `ready` once it passes) — parity with vanilla `updateCountdowns`, which
// only rewrote the cooldown label text. Errors are rethrown after
// recording them so `usePolling` reports failure to the live pill; the
// error state replaces only the stats area while no data has loaded yet
// (vanilla leaves the grid empty in that case). Pastel provider tints are
// dropped: the avatar is a neutral bordered square with the provider
// initial.

import { useEffect, useState, type ReactNode } from 'react';
import { Activity, AlertTriangle, Clock, Layers, Zap } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/shell/StateViews';
import { StatStrip } from '@/components/shell/StatStrip';
import { ZodApi } from '@/lib/api';
import { fmtDuration, fmtNumber, pillClass, statusLabel, timeAgo } from '@/lib/format';
import { usePolling } from '@/lib/polling';
import { cn } from '@/lib/utils';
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
 * `cooldown m:ss` while future, `ready` once the cooldown has passed,
 * `null` when the bucket is not cooling (no countdown rendered).
 */
function cooldownLabel(pool: PoolCard, nowMs: number): string | null {
  if (pool.state !== '60s-COOLDOWN' || !pool.cooldownUntil) return null;
  const until = Date.parse(pool.cooldownUntil);
  if (!Number.isFinite(until)) return null;
  const left = until - nowMs;
  if (left <= 0) return 'ready';
  const totalSeconds = Math.ceil(left / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `cooldown ${minutes}:${String(seconds).padStart(2, '0')}`;
}

function PoolBucketCard({ pool, nowMs }: { pool: PoolCard; nowMs: number }) {
  const cooldown = cooldownLabel(pool, nowMs);
  const metrics: Array<{ value: number; label: string }> = [
    { value: pool.callsToday, label: 'calls' },
    { value: pool.errorsToday, label: 'errors' },
    { value: pool.cooldownsToday, label: 'cooldowns' },
  ];

  return (
    <article className="rounded-lg border border-border bg-card p-[15px]">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-[12px] border border-border bg-muted text-xs font-extrabold text-foreground uppercase"
        >
          {(pool.provider || '?').slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div title={pool.model} className="truncate text-xs font-semibold text-foreground">
            {pool.model}
          </div>
          <div className="mt-px truncate text-[11px] text-muted-foreground capitalize">
            {pool.provider}
          </div>
        </div>
        <Badge status={pillClass(pool.state)} className="shrink-0 rounded-full">
          {statusLabel(pool.state)}
        </Badge>
      </div>

      <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-border pt-3">
        {metrics.map((metric) => (
          <div key={metric.label} className="min-w-0">
            <strong className="block text-base font-semibold tracking-tight text-foreground tabular-nums">
              {fmtNumber(metric.value)}
            </strong>
            <span className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              {metric.label}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
        <span>
          {pool.lastCallAt ? `last call ${timeAgo(pool.lastCallAt)}` : 'no calls yet'}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {pool.dailyCapRemaining !== null && pool.dailyCapRemaining !== undefined ? (
            <span className="tabular-nums">
              {fmtNumber(pool.dailyCapRemaining)} daily-cap left
            </span>
          ) : null}
          {cooldown ? (
            <span
              className={cn(
                'font-mono text-xs font-semibold tabular-nums',
                cooldown === 'ready' ? 'text-emerald-400' : 'text-amber-400',
              )}
            >
              {cooldown}
            </span>
          ) : (
            <span className="font-mono">
              {pool.lastTool || 'idle'}
              {pool.lastDurationMs !== null && pool.lastDurationMs !== undefined
                ? ` · ${fmtDuration(pool.lastDurationMs)}`
                : ''}
            </span>
          )}
        </span>
      </div>
    </article>
  );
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
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-3">
            {pools.map((pool) => (
              <PoolBucketCard
                key={`${pool.provider}:${pool.model}`}
                pool={pool}
                nowMs={nowMs}
              />
            ))}
          </div>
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
