'use client';

// Overview page (`/`) — React port of the former vanilla index page.
// Polls `ZodApi.overview()` + `ZodApi.events({limit: 100})` every 15s
// (vanilla `UI.poll(refresh, 15_000)`). The fetch dedupes events by id
// newest-first capped at 100 (vanilla `mergeEvents`, widened for insight
// derivation); the Recent panel renders only the newest 8 of the merged
// list, so its output is unchanged. Insights are derived from the merged
// latest-100 list on each successful poll. Errors are rethrown after
// recording them so `usePolling` reports failure into the live-status
// context; the error state replaces only the stats area while no
// overview data has loaded yet (vanilla `renderStats` guard).

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Activity, Inbox, Send, Shuffle, Terminal, Zap } from 'lucide-react';

import { InsightCards } from '@/components/beautiful-ui/insight-cards';
import { EmptyState, ErrorState, LoadingState } from '@/components/shell/StateViews';
import { StatStrip } from '@/components/shell/StatStrip';
import { EventRow } from '@/components/shell/EventRow';
import { ZodApi } from '@/lib/api';
import { fmtNumber, STAGE_META } from '@/lib/format';
import { deriveInsights } from '@/lib/insights';
import { usePolling } from '@/lib/polling';
import type { MachineEventDto } from '@/handlers/machine';
import type { OverviewResponse, OverviewStage } from '@/handlers/overview';

// Stage order mirrors `OVERVIEW_STAGES` from `handlers/overview`
// (imported type-only here; the const itself stays server-side).
const STAGES: OverviewStage[] = ['queued', 'fetching', 'auditing', 'routing', 'delivered'];

/** Port of vanilla `mergeEvents`: dedupe by id (fallback created+tool),
 * newest-first by `created`, capped at 100 for insight derivation
 * (Recent renders the first 8). */
function mergeEvents(
  existing: MachineEventDto[],
  incoming: MachineEventDto[],
): MachineEventDto[] {
  const byId = new Map<string, MachineEventDto>();
  for (const event of existing) byId.set(event.id || event.created + event.tool, event);
  for (const event of incoming) byId.set(event.id || event.created + event.tool, event);
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
    .slice(0, 100);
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

const TEXT_LINK_CLASS =
  'shrink-0 pt-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none';

export function OverviewPage() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [events, setEvents] = useState<MachineEventDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function refresh(): Promise<void> {
    try {
      const data = await ZodApi.overview();
      setOverview(data);
      setLoading(false);
      setLoadError('');
      const recent = await ZodApi.events({ limit: 100 });
      setEvents((prev) => mergeEvents(prev, recent.events ?? []));
    } catch (error) {
      setLoading(false);
      setLoadError(error instanceof Error ? error.message : String(error));
      // Rethrow so `usePolling` reports the failure to the live pill.
      throw error;
    }
  }

  usePolling(refresh, 15_000);

  const counts = overview?.counts;
  const stats = overview?.stats;
  const activeAgents = Number(stats?.activeAgents || 0);

  // Derived from the merged latest-100 events on each poll-driven render
  // (`setEvents` in `refresh` re-runs this memo); 24 IST hourly buckets.
  const insights = useMemo(() => deriveInsights(events, Date.now()), [events]);
  const inFlight =
    Number(counts?.fetching || 0) + Number(counts?.auditing || 0) + Number(counts?.routing || 0);

  const statItems = [
    {
      icon: Activity,
      value: fmtNumber(activeAgents),
      label: 'Active agents',
      sub: 'seen in the last 10 minutes',
      note: 'live',
    },
    {
      icon: Zap,
      value: fmtNumber(stats?.recentCalls || 0),
      label: 'Tool calls',
      sub: 'retained in the 24h ring',
      note: '24h',
    },
    {
      icon: Inbox,
      value: fmtNumber(inFlight),
      label: 'In flight',
      sub: 'fetching · auditing · routing',
      note: 'now',
    },
    {
      icon: Send,
      value: fmtNumber(stats?.deliveredToday || 0),
      label: 'Delivered today',
      sub: 'routed to a Discord channel',
      note: 'today',
    },
    {
      icon: Shuffle,
      value: fmtNumber(stats?.batonPasses || 0),
      label: 'Baton passes',
      sub: '429 / 413 fallback in the ring',
      note: 'ring',
    },
  ];

  return (
    <div className="space-y-4 p-4 sm:p-5">
      {loading && !overview ? (
        <LoadingState label="Reading pipeline state…" />
      ) : loadError && !overview ? (
        <ErrorState title="Overview unavailable" detail={loadError} />
      ) : (
        <StatStrip items={statItems} />
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.9fr)]">
        <Panel
          title="Pipeline"
          sub="Every candidate between discovery and Discord."
          action={
            <Link href="/flow" className={TEXT_LINK_CLASS}>
              Open flow →
            </Link>
          }
        >
          {!overview ? (
            <LoadingState label="Loading stages…" />
          ) : (
            <div className="grid grid-cols-2 gap-2 min-[681px]:grid-cols-3 lg:grid-cols-5">
              {STAGES.map((stage) => (
                <Link
                  key={stage}
                  href="/flow"
                  className="rounded-lg border border-border bg-card px-3 py-3 transition-colors hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <strong className="block text-[22px] leading-none font-semibold tracking-tight text-foreground tabular-nums">
                    {fmtNumber(counts?.[stage] || 0)}
                  </strong>
                  <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-foreground" />
                    {STAGE_META[stage].label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {STAGE_META[stage].hint}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Insights" sub="Hourly machine activity over the last 24 hours.">
          {!overview ? (
            <LoadingState label="Loading insights…" />
          ) : (
            <InsightCards insights={insights} />
          )}
        </Panel>
      </div>

      <Panel
        title="Recent tool calls"
        sub="Fetch, sanitize, audit, route — the last few things the machine did."
        action={
          <Link href="/glass" className={TEXT_LINK_CLASS}>
            Open glass →
          </Link>
        }
      >
        {events.length ? (
          <div className="flex flex-col gap-2">
            {events.slice(0, 8).map((event) => (
              <EventRow key={event.id || event.created + event.tool} event={event} compact />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No calls yet"
            detail="The machine event ring is empty."
            icon={Terminal}
          />
        )}
      </Panel>
    </div>
  );
}
