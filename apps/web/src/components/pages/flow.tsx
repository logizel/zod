'use client';

// Pipeline Flow page (`/flow`) — React port of
// `apps/web/public/flow.html`: a 5-stage kanban from
// `ZodApi.overview()`, polled every 10s with a manual Refresh button.
// Vanilla parity: a card is a whole-card source link only when its URL
// is http(s) (`safeUrl`), otherwise a plain div — no dead `#` link; the
// toolbar label starts as `Waiting for a snapshot…`, becomes
// `Last refresh failed` when the first load fails (the kanban area
// then shows the `Flow unavailable` error state), and otherwise reads
// `Updated {fmtTime} IST · {total} cards`. Errors are rethrown after
// recording them so `usePolling` reports failure to the live pill; a
// failed refresh with data already loaded keeps the last snapshot.
// Above the kanban, a Beautiful UI flowchart strip (static port of
// upstream `Flowchart`) summarises the same stage counts; it renders
// only once data has loaded, so loading/error states are unchanged.

import { useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';

import { FlowchartStrip } from '@/components/beautiful-ui/flowchart-strip';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState } from '@/components/shell/StateViews';
import { PipelineBadge } from '@/components/shell/EventRow';
import { ZodApi } from '@/lib/api';
import { fmtCurrency, fmtNumber, fmtTime, hostOf, STAGE_META, timeAgo } from '@/lib/format';
import { useLiveStatus, usePolling } from '@/lib/polling';
import { cn } from '@/lib/utils';
import type { OverviewCard, OverviewResponse, OverviewStage } from '@/handlers/overview';

// Column order mirrors `OVERVIEW_STAGES` from `handlers/overview`
// (imported type-only here; the const itself stays server-side).
const STAGES: OverviewStage[] = ['queued', 'fetching', 'auditing', 'routing', 'delivered'];

/** Port of vanilla `safeUrl`: only http:/https: URLs survive. */
function safeUrl(url: string): string {
  try {
    const parsed = new URL(String(url));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

const CHIP_CLASS =
  'inline-flex max-w-full shrink-0 items-center gap-1 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground';

/** Stage progress dots (vanilla `dots`): filled up to and including the
 * current stage, the current dot enlarged — neutral tokens, no tints. */
function StageDots({ stageIndex }: { stageIndex: number }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1">
      {STAGES.map((stage, i) => (
        <span
          key={stage}
          className={cn(
            'rounded-full',
            i === stageIndex
              ? 'size-[7px] bg-foreground'
              : i < stageIndex
                ? 'size-[5px] bg-foreground'
                : 'size-[5px] bg-muted-foreground/40',
          )}
        />
      ))}
    </span>
  );
}

function FlowCard({ card, stageIndex }: { card: OverviewCard; stageIndex: number }) {
  const url = safeUrl(card.url);
  const source = card.source || hostOf(card.url) || 'unknown source';
  const model = [card.provider, card.model].filter(Boolean).join(' · ');

  const content = (
    <>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex max-w-[65%] items-center gap-1 truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          <ExternalLink size={10} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{source}</span>
        </span>
        {card.prize_cash_inr !== null && card.prize_cash_inr !== undefined ? (
          <span className="shrink-0 text-[11px] font-semibold text-emerald-400 tabular-nums">
            {fmtCurrency(card.prize_cash_inr)}
          </span>
        ) : null}
      </div>
      <h3 className="mb-2 line-clamp-2 text-[13px] leading-snug font-medium text-foreground">
        {card.title || 'Untitled candidate'}
      </h3>
      <div className="mb-2 flex flex-wrap gap-1">
        <PipelineBadge kind={card.pipeline || 'unknown'} label={card.pipeline || 'unknown'} />
        {card.channel ? <span className={CHIP_CLASS}>{card.channel}</span> : null}
      </div>
      {model || card.tool || card.step ? (
        <div className="mb-2 flex min-w-0 flex-wrap gap-1.5">
          {model ? <span className={CHIP_CLASS}>{model}</span> : null}
          {card.tool ? <span className={CHIP_CLASS}>{card.tool}</span> : null}
          {card.step ? <span className={CHIP_CLASS}>{card.step}</span> : null}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <StageDots stageIndex={stageIndex} />
        <span className="text-[11px] whitespace-nowrap text-muted-foreground">
          {timeAgo(card.updated)}
        </span>
      </div>
    </>
  );

  const cardClass =
    'block rounded-lg border border-border bg-card p-3 ' +
    (url
      ? 'transition-colors hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none'
      : '');

  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className={cardClass}>
      {content}
    </a>
  ) : (
    <div className={cardClass}>{content}</div>
  );
}

export function FlowPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const { reportSuccess, reportFailure } = useLiveStatus();

  async function refresh(): Promise<void> {
    try {
      const body = await ZodApi.overview();
      setData(body);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      // Rethrow so `usePolling` reports the failure to the live pill.
      throw error;
    }
  }

  usePolling(refresh, 10_000);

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

  const totalCards = data
    ? STAGES.reduce((sum, stage) => sum + Number(data.counts?.[stage] || 0), 0)
    : 0;
  const updatedLabel = data
    ? `Updated ${fmtTime(new Date(data.ts || Date.now()).toISOString())} IST · ${fmtNumber(totalCards)} cards`
    : loadError
      ? 'Last refresh failed'
      : 'Waiting for a snapshot…';

  return (
    <div className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{updatedLabel}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Refreshes every 10 s</span>
          <Button type="button" variant="ghost" size="sm" onClick={handleManualRefresh}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {!data && loadError ? (
        <ErrorState title="Flow unavailable" detail={loadError} />
      ) : !data ? (
        <LoadingState />
      ) : (
        <>
          <FlowchartStrip
            stages={STAGES.map((stage) => ({
              key: stage,
              label: STAGE_META[stage].label,
              hint: STAGE_META[stage].hint,
              count:
                data.counts?.[stage] ||
                (Array.isArray(data.stages?.[stage]) ? data.stages[stage].length : 0),
            }))}
          />
          <div className="overflow-x-auto pb-2">
          <div className="grid min-w-[1080px] grid-cols-5 gap-3">
            {STAGES.map((stage, stageIndex) => {
              const cards = Array.isArray(data.stages?.[stage]) ? data.stages[stage] : [];
              const count = data.counts?.[stage] || cards.length;
              return (
                <section
                  key={stage}
                  className="flex min-h-[480px] flex-col gap-2 rounded-lg border border-border bg-background p-3"
                >
                  <div className="flex items-center justify-between gap-2 px-1 pt-0.5 pb-1">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                      <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-foreground" />
                      {STAGE_META[stage].label}
                    </span>
                    <span className="min-w-[22px] rounded-full bg-muted px-2 py-0.5 text-center text-[10px] font-semibold text-muted-foreground tabular-nums">
                      {fmtNumber(count)}
                    </span>
                  </div>
                  <div className="px-1 text-[11px] text-muted-foreground">
                    {STAGE_META[stage].hint}
                  </div>
                  {cards.length ? (
                    cards.map((card) => (
                      <FlowCard key={card.id || card.url} card={card} stageIndex={stageIndex} />
                    ))
                  ) : (
                    <div className="flex min-h-[84px] flex-1 items-center justify-center rounded-lg border border-dashed border-border text-[11px] text-muted-foreground">
                      No cards here
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          </div>
        </>
      )}
    </div>
  );
}
