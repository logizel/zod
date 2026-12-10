'use client';

// Audit & Rejection page (`/audit`) — React port of
// `apps/web/public/audit.html`: poll `ZodApi.boards({})` every 15s and
// derive the decisions timeline client-side from the `audit-log` board
// (verdict + text filters, newest-first, capped at 150 rows), plus the
// cold-ledger point lookup. Errors are rethrown after recording them so
// `usePolling` reports failure to the live pill; a failed refresh with
// data already loaded keeps the last snapshot.

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Clock,
  Database,
  Filter,
  RefreshCw,
  Search,
  Shield,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { TombstoneDetails } from '@/components/pages/boards';
import { EmptyState, ErrorState, LoadingState } from '@/components/shell/StateViews';
import { StatStrip } from '@/components/shell/StatStrip';
import { ZodApi } from '@/lib/api';
import {
  fmtCurrency,
  fmtDate,
  fmtDateTime,
  fmtNumber,
  fmtTime,
  statusLabel,
  timeAgo,
} from '@/lib/format';
import { useLiveStatus, usePolling } from '@/lib/polling';
import { cn } from '@/lib/utils';
import type { Tombstone } from '@/handlers/boards';

type AuditRow = Record<string, unknown>;

type LookupState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; tombstone: Tombstone | null };

const VERDICT_OPTIONS = [
  { value: '', label: 'All verdicts' },
  { value: 'rejected', label: 'rejected' },
  { value: 'tombstoned', label: 'tombstoned' },
  { value: 'audited', label: 'audited' },
];

const FIELD_LABEL_CLASS = 'text-xs font-medium text-muted-foreground';
const META_CHIP_CLASS =
  'inline-flex shrink-0 items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground';

/** Defensive row field read: board rows stay `Record<string, unknown>`. */
function field(row: AuditRow, key: string): string {
  return String(row[key] ?? '');
}

/** Port of vanilla `safeHash`. */
function safeHash(value: unknown): string {
  return String(value || '').trim();
}

/** Port of vanilla `isTombstone`. */
function isTombstone(row: AuditRow): boolean {
  return String(row.pipeline) === 'tombstone' || Boolean(row.terminal_status);
}

/** Port of vanilla `rowStatus`. */
function rowStatus(row: AuditRow): string {
  if (isTombstone(row)) return 'tombstoned';
  return String(row.status || 'audited');
}

/** Port of vanilla `rowTime`. */
function rowTime(row: AuditRow): string {
  return field(row, 'decided_at') || field(row, 'end_date') || field(row, 'updated');
}

function rowTimeMs(row: AuditRow): number {
  const ms = Date.parse(rowTime(row));
  return Number.isFinite(ms) ? ms : 0;
}

/** Port of vanilla `dotStyle` colors on neutral tokens. */
function dotClass(status: string): string {
  if (status === 'tombstoned') return 'bg-amber-400';
  if (status === 'rejected') return 'bg-rose-400';
  return 'bg-sky-400';
}

/** Port of vanilla `timelineItem`. */
function TimelineItem({
  row,
  onColdLedger,
}: {
  row: AuditRow;
  onColdLedger: (hash: string) => void;
}) {
  const status = rowStatus(row);
  const hash = safeHash(row.url_hash);
  const tombstone = isTombstone(row);
  const title = tombstone
    ? field(row, 'title') || 'Rejected: ' + (field(row, 'terminal_status') || 'tombstoned')
    : field(row, 'title') || 'Untitled opportunity';
  const time = rowTime(row);
  const organizer = field(row, 'organizer');
  const source = field(row, 'source');
  const channel = field(row, 'bucket_channel');
  const prize = row.prize_cash_inr;

  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-[13px] -left-[18px] size-2.5 rounded-full border-2 border-background',
          dotClass(status),
        )}
      />
      <div className="rounded-lg border border-border bg-card px-3.5 py-3">
        <div className="flex items-start justify-between gap-2.5">
          <span className="min-w-0 text-[13px] font-medium text-foreground">{title}</span>
          <span className="shrink-0 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
            {time ? timeAgo(time) : '—'}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <Badge
            status={status === 'audited' ? 'start' : 'error'}
            className="shrink-0 rounded-full"
          >
            {statusLabel(status)}
          </Badge>
          {organizer ? <span>{organizer}</span> : null}
          {source ? <span>source: {source}</span> : null}
          {channel ? <span className={META_CHIP_CLASS}>{channel}</span> : null}
          {prize !== null && prize !== undefined && !tombstone ? (
            <span className="font-mono tabular-nums">{fmtCurrency(prize)}</span>
          ) : null}
          {hash ? <span className="font-mono">{hash.slice(0, 16)}…</span> : null}
          {time ? (
            <span title={fmtDateTime(time)} className="tabular-nums">
              {fmtDate(time)}
            </span>
          ) : null}
        </div>
        {hash ? (
          <div className="mt-2 flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onColdLedger(hash)}
            >
              <Database size={12} aria-hidden="true" />
              Cold ledger
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function AuditPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [dataTs, setDataTs] = useState<number | null>(null);
  const [hasData, setHasData] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');

  const [lookupHash, setLookupHash] = useState('');
  const [lookupState, setLookupState] = useState<LookupState>({ kind: 'idle' });
  const lookupInputRef = useRef<HTMLInputElement>(null);

  const { reportSuccess, reportFailure } = useLiveStatus();

  async function refresh(): Promise<void> {
    try {
      const data = await ZodApi.boards({});
      const auditBoard = (Array.isArray(data.boards) ? data.boards : []).find(
        (board) => board.tab === 'audit-log',
      );
      setRows(auditBoard ? auditBoard.rows || [] : []);
      setDataTs(data.ts || Date.now());
      setHasData(true);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      // Rethrow so `usePolling` reports the failure to the live pill.
      throw error;
    }
  }

  usePolling(refresh, 15_000);

  function handleManualRefresh(): void {
    void (async () => {
      try {
        await refresh();
        reportSuccess();
      } catch {
        reportFailure();
      }
    })();
  }

  /** Port of vanilla `filtered` + newest-first sort. */
  const visible = rows
    .filter((row) => {
      if (statusFilter && rowStatus(row) !== statusFilter) return false;
      const needle = query.trim().toLowerCase();
      if (!needle) return true;
      const haystack = [
        field(row, 'title'),
        field(row, 'organizer'),
        field(row, 'source'),
        field(row, 'url_hash'),
        field(row, 'terminal_status'),
        field(row, 'bucket_channel'),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    })
    .sort((a, b) => rowTimeMs(b) - rowTimeMs(a));

  const rejected = rows.filter((row) => rowStatus(row) === 'rejected').length;
  const tombstoned = rows.filter((row) => rowStatus(row) === 'tombstoned').length;
  const audited = rows.filter((row) => rowStatus(row) === 'audited').length;
  const hashes = new Set(rows.map((row) => safeHash(row.url_hash)).filter(Boolean)).size;
  const latest = rows
    .map((row) => Date.parse(rowTime(row)))
    .filter(Number.isFinite)
    .sort((a, b) => b - a)[0];

  const statItems = [
    {
      icon: X,
      value: fmtNumber(rejected),
      label: 'Rejected',
      sub: 'refused by the audit gate',
      note: 'audit',
    },
    {
      icon: Shield,
      value: fmtNumber(tombstoned),
      label: 'Tombstoned',
      sub: 'cold ledger dedup marks',
      note: 'cold',
    },
    {
      icon: Search,
      value: fmtNumber(audited),
      label: 'Audited',
      sub: 'verified, not yet routed',
      note: 'hot',
    },
    {
      icon: Database,
      value: fmtNumber(hashes),
      label: 'Hashes',
      sub: 'lookup-able URL hashes',
      note: 'ledger',
    },
    {
      icon: Clock,
      value: latest ? timeAgo(new Date(latest).toISOString()) : '—',
      label: 'Last decision',
      sub: latest ? fmtDateTime(new Date(latest).toISOString()) : 'no decisions yet',
      note: 'latest',
    },
  ];

  const updatedLabel = loadError
    ? 'Last refresh failed'
    : hasData
      ? `Updated ${fmtTime(new Date(dataTs || Date.now()).toISOString())}`
      : 'Waiting for the audit log…';

  const timelineSub =
    hasData && rows.length && visible.length
      ? `${visible.length} of ${rows.length} audit rows · newest decision first`
      : 'Rejections, tombstones, and audited rows, newest first.';

  /** Port of vanilla `lookup` (result renders inline, as `renderLookup`). */
  async function lookup(rawHash: string): Promise<void> {
    const clean = safeHash(rawHash);
    if (!clean) return;
    setLookupHash(clean);
    setLookupState({ kind: 'loading' });
    try {
      const data = await ZodApi.auditOlder(clean);
      setLookupState({ kind: 'ready', tombstone: data ? data.tombstone : null });
    } catch (error) {
      setLookupState({
        kind: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  function handleLookupSubmit(submitEvent: FormEvent<HTMLFormElement>): void {
    submitEvent.preventDefault();
    void lookup(lookupHash);
  }

  function handleLookupClear(): void {
    setLookupHash('');
    setLookupState({ kind: 'idle' });
    lookupInputRef.current?.focus();
  }

  function handleTimelineColdLedger(hash: string): void {
    void lookup(hash);
    lookupInputRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function handleStatusChange(changeEvent: ChangeEvent<HTMLSelectElement>): void {
    setStatusFilter(changeEvent.target.value);
  }

  function handleQueryChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    setQuery(changeEvent.target.value);
  }

  return (
    <div className="space-y-4 p-4 sm:p-5">
      {!hasData && !loadError ? (
        <LoadingState label="Reading the audit log…" />
      ) : loadError && !hasData ? (
        <ErrorState title="Audit log unavailable" detail={loadError} />
      ) : (
        <StatStrip items={statItems} />
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-status" className={FIELD_LABEL_CLASS}>
              Verdict
            </label>
            <NativeSelect
              id="f-status"
              className="w-full"
              value={statusFilter}
              onChange={handleStatusChange}
            >
              {VERDICT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex min-w-[180px] flex-1 flex-col gap-1.5">
            <label htmlFor="f-q" className={FIELD_LABEL_CLASS}>
              Search
            </label>
            <Input
              id="f-q"
              type="search"
              placeholder="Title, organizer, source, hash…"
              value={query}
              onChange={handleQueryChange}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{updatedLabel}</span>
          <Button
            type="button"
            id="audit-refresh"
            variant="ghost"
            size="sm"
            onClick={handleManualRefresh}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0 rounded-lg border border-border bg-background p-4">
          <div className="mb-3.5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">Decisions timeline</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{timelineSub}</p>
            </div>
            <Badge variant="outline" className="shrink-0 rounded-full tabular-nums">
              {visible.length} {visible.length === 1 ? 'row' : 'rows'}
            </Badge>
          </div>

          {!hasData && !loadError ? (
            <LoadingState label="Reading the audit log…" />
          ) : !hasData && loadError ? (
            <ErrorState title="Could not load decisions" detail={loadError} />
          ) : !rows.length ? (
            <EmptyState
              title="The audit log is empty"
              detail="Rejections and audited candidates will appear here."
              icon={Shield}
            />
          ) : !visible.length ? (
            <EmptyState
              title="No matching verdicts"
              detail="Clear the search or pick another verdict."
              icon={Filter}
            />
          ) : (
            <div className="relative flex flex-col gap-2.5 pl-[18px]">
              <span
                aria-hidden="true"
                className="absolute top-2 bottom-2 left-[4px] w-0.5 rounded-full bg-border"
              />
              {visible.slice(0, 150).map((row, index) => (
                <TimelineItem
                  key={`${field(row, 'url_hash') || field(row, 'id') || 'row'}-${index}`}
                  row={row}
                  onColdLedger={handleTimelineColdLedger}
                />
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-background p-4">
          <div className="mb-3.5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">Cold ledger lookup</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Point lookup by URL hash in Turso.
              </p>
            </div>
            <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[11px] border border-border text-muted-foreground">
              <Database size={17} aria-hidden="true" />
            </span>
          </div>

          <form id="lookup-form" autoComplete="off" onSubmit={handleLookupSubmit}>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lookup-hash" className={FIELD_LABEL_CLASS}>
                URL hash
              </label>
              <Input
                ref={lookupInputRef}
                id="lookup-hash"
                type="text"
                className="font-mono"
                placeholder="sha256-style hash…"
                spellCheck={false}
                value={lookupHash}
                onChange={(changeEvent) => setLookupHash(changeEvent.target.value)}
              />
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <Button
                type="submit"
                id="lookup-btn"
                disabled={lookupState.kind === 'loading'}
              >
                Look up
              </Button>
              <Button
                type="button"
                id="lookup-clear"
                variant="ghost"
                onClick={handleLookupClear}
              >
                Clear
              </Button>
            </div>
          </form>

          <div className="mt-3" id="lookup-result">
            {lookupState.kind === 'idle' ? (
              <p className="text-xs text-muted-foreground">
                Cold rows survive the 24-hour hot ring. Lookups are read-only.
              </p>
            ) : lookupState.kind === 'loading' ? (
              <LoadingState label="Querying the cold ledger…" />
            ) : lookupState.kind === 'error' ? (
              <ErrorState title="Lookup failed" detail={lookupState.message} />
            ) : (
              <TombstoneDetails
                tombstone={lookupState.tombstone}
                emptyDetail="That hash is not in the Turso tombstone ledger."
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
