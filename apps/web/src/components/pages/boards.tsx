'use client';

// Boards page (`/boards`) — React port of `apps/web/public/boards.html`:
// poll `ZodApi.boards(params)` every 30s, channel-board tabs persisted in
// `localStorage`, server-side filters, stat strip, and the tombstone-only
// cold-ledger drawer from the `Cold ledger` button on tombstone rows.
// The status filter is a Beautiful UI filter-pill radiogroup driving the
// same server `status` param the old native select fed.
// Rows are never clickable (no details drawer). Errors are rethrown after
// recording them so `usePolling` reports failure to the live pill; a failed
// refresh with data already loaded keeps the last snapshot and the toolbar
// label reads `Last refresh failed`.

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  ArrowUpRight,
  Database,
  LayoutGrid,
  RefreshCw,
  Route,
  Search,
  Send,
  Shield,
  X,
} from 'lucide-react';

import { FilterPills } from '@/components/beautiful-ui/filter-pills';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PipelineBadge } from '@/components/shell/EventRow';
import { EmptyState, ErrorState, LoadingState } from '@/components/shell/StateViews';
import { StatStrip } from '@/components/shell/StatStrip';
import { ZodApi, type BoardsParams } from '@/lib/api';
import { buildBoardsParams, EMPTY_BOARDS_FILTERS, type BoardsFilters } from '@/lib/boards-params';
import {
  fmtCurrency,
  fmtDate,
  fmtDateTime,
  fmtNumber,
  fmtTime,
  pillClass,
  statusLabel,
  type PillVariant,
} from '@/lib/format';
import { useLiveStatus, usePolling } from '@/lib/polling';
import { cn } from '@/lib/utils';
import type { BoardTab, Tombstone } from '@/handlers/boards';

type BoardRow = Record<string, unknown>;

// Port of vanilla `TAB_KEY` / `TAB_DEFS` / `readStoredTab` / `storeTab`.
const TAB_KEY = 'zod:dashboard:activeTab';
const DEFAULT_TAB = 'events-local';

const TAB_DEFS = [
  { tab: 'events-local', label: 'Events · Local' },
  { tab: 'events-travel', label: 'Events · Travel' },
  { tab: 'events-online', label: 'Events · Online' },
  { tab: 'tba-queue', label: 'TBA Queue' },
  { tab: 'jobs-sys', label: 'Jobs · Systems' },
  { tab: 'jobs-general', label: 'Jobs · General' },
  { tab: 'loot', label: 'Loot' },
  { tab: 'audit-log', label: 'Audit Log' },
];
const TAB_KEYS = new Set(TAB_DEFS.map((def) => def.tab));

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'candidate', label: 'candidate' },
  { value: 'audited', label: 'audited' },
  { value: 'routed', label: 'routed' },
  { value: 'rejected', label: 'rejected' },
  { value: 'tombstoned', label: 'tombstoned' },
  { value: 'expired', label: 'expired' },
];

function readStoredTab(): string {
  if (typeof window === 'undefined') return DEFAULT_TAB;
  try {
    const stored = window.localStorage.getItem(TAB_KEY);
    if (stored && TAB_KEYS.has(stored)) return stored;
  } catch {
    /* private mode */
  }
  return DEFAULT_TAB;
}

function storeTab(tab: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TAB_KEY, tab);
  } catch {
    /* private mode */
  }
}

/** Defensive row field read: boards rows stay `Record<string, unknown>`. */
function field(row: BoardRow, key: string): string {
  return String(row[key] ?? '');
}

function isTombstoneRow(row: BoardRow): boolean {
  return String(row.pipeline) === 'tombstone' || Boolean(row.terminal_status);
}

/** Port of vanilla `safeUrl`: only http:/https: URLs survive as links. */
function safeUrl(value: unknown): string {
  try {
    const parsed = new URL(String(value));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

/** Port of vanilla `linkFrom`: string / JSON-string / array / {url,href,link}. */
function linkFrom(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    if (value.trim().startsWith('{')) {
      try {
        return linkFrom(JSON.parse(value));
      } catch {
        return safeUrl(value);
      }
    }
    return safeUrl(value);
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = linkFrom(entry);
      if (found) return found;
    }
    return '';
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['url', 'href', 'link']) {
      const found = safeUrl(record[key]);
      if (found) return found;
    }
  }
  return '';
}

/** Port of vanilla `primaryLink`. */
function primaryLink(row: BoardRow): string {
  let links: unknown = row.links;
  if (typeof links === 'string') {
    try {
      links = JSON.parse(links);
    } catch {
      links = null;
    }
  }
  if (links && typeof links === 'object') {
    const record = links as Record<string, unknown>;
    for (const key of ['official', 'registration', 'apply', 'source', 'event']) {
      const found = linkFrom(record[key]);
      if (found) return found;
    }
    for (const value of Object.values(record)) {
      const found = linkFrom(value);
      if (found) return found;
    }
  }
  return safeUrl(row.url);
}

/** Port of vanilla `boardPillClass`. */
function boardPillClass(status: string): PillVariant {
  const value = String(status || '').toLowerCase();
  if (value === 'rejected' || value === 'tombstoned') return 'error';
  if (value === 'routed') return 'ok';
  if (value === 'audited') return 'start';
  if (value === 'expired') return 'skip';
  return pillClass(value);
}

function isTbaRow(row: BoardRow): boolean {
  const deadlines = row.deadlines;
  return (
    typeof deadlines === 'object' &&
    deadlines !== null &&
    (deadlines as Record<string, unknown>).tba === true
  );
}

const XS_CHIP_CLASS =
  'inline-flex shrink-0 items-center rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground';
const CHANNEL_CHIP_CLASS =
  'inline-flex shrink-0 items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground';
const FIELD_LABEL_CLASS = 'text-xs font-medium text-muted-foreground';
const MUTED_CELL_CLASS = 'text-muted-foreground';

/**
 * Tombstone lookup card (port of the vanilla `renderTombstone` found-branch,
 * shared verbatim with the audit page's inline lookup result). The
 * not-found copy differs per page, so it arrives as `emptyDetail`.
 */
export function TombstoneDetails({
  tombstone,
  emptyDetail,
}: {
  tombstone: Tombstone | null;
  emptyDetail: string;
}) {
  if (!tombstone) {
    return (
      <EmptyState title="No cold tombstone" detail={emptyDetail} icon={Database} />
    );
  }
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'URL hash', value: String(tombstone.url_hash ?? ''), mono: true },
    { label: 'Fingerprint', value: String(tombstone.fingerprint ?? ''), mono: true },
    { label: 'Terminal', value: String(tombstone.terminal_status ?? '') },
    { label: 'Source', value: String(tombstone.source ?? '') || '—' },
    { label: 'Decided', value: fmtDateTime(tombstone.decided_at) },
  ];
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-3.5">
      <div className="text-sm font-semibold text-foreground">
        {String(tombstone.terminal_status ?? '') || 'tombstoned'}
      </div>
      <dl className="mt-2 grid grid-cols-[92px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-[11px]">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className={cn('break-all text-foreground', row.mono && 'font-mono')}>
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export type TombstoneBodyState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; tombstone: Tombstone | null };

/** Cold-ledger drawer (port of the vanilla boards drawer; SheetContent's
 * built-in close button is the only close affordance). */
export function TombstoneSheet({
  open,
  onOpenChange,
  sub,
  body,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sub: string;
  body: TombstoneBodyState;
  onCloseAutoFocus?: ComponentProps<typeof SheetContent>['onCloseAutoFocus'];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        aria-label="Cold tombstone ledger"
        className="flex w-[min(540px,94vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <div className="border-b border-border px-5 pt-[18px] pr-12 pb-3.5">
          <div className="text-[9px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
            Cold ledger · Turso
          </div>
          <SheetTitle className="mt-1 text-base font-semibold">Tombstone</SheetTitle>
          <SheetDescription className="mt-1 text-[11px] break-all">{sub}</SheetDescription>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-6">
          {body.kind === 'loading' ? (
            <LoadingState label="Querying the cold ledger…" />
          ) : body.kind === 'error' ? (
            <ErrorState title="Cold ledger unavailable" detail={body.message} />
          ) : (
            <TombstoneDetails
              tombstone={body.tombstone}
              emptyDetail="This hash is not present in the Turso ledger."
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Port of vanilla `opportunityCell`. */
function OpportunityCell({ row }: { row: BoardRow }) {
  const title = field(row, 'title') || 'Untitled opportunity';
  const organizer = field(row, 'organizer');
  const tags: ReactNode[] = [];

  if (isTombstoneRow(row)) {
    tags.push(
      <span key="terminal" className={XS_CHIP_CLASS}>
        {field(row, 'terminal_status') || 'tombstoned'}
      </span>,
    );
    const source = field(row, 'source');
    if (source) {
      tags.push(
        <span key="source" className={XS_CHIP_CLASS}>
          {source}
        </span>,
      );
    }
    const hash = field(row, 'url_hash');
    if (hash) {
      tags.push(
        <span key="hash" title={hash} className="font-mono text-[10px] text-muted-foreground">
          {hash.slice(0, 12)}…
        </span>,
      );
    }
  } else if (isTbaRow(row)) {
    tags.push(
      <span
        key="tba"
        className="inline-flex shrink-0 items-center rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400"
      >
        TBA
      </span>,
    );
  }

  return (
    <div className="min-w-0">
      <div className="text-sm font-medium text-foreground">{title}</div>
      {organizer || tags.length ? (
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {organizer ? <span>{organizer}</span> : null}
          {organizer && tags.length ? <span aria-hidden="true">·</span> : null}
          {tags}
        </div>
      ) : null}
    </div>
  );
}

/** Port of vanilla `sourceCell`: cold-ledger button for tombstones, else the
 * official link, else a muted dash. */
function SourceCell({
  row,
  onColdLedger,
}: {
  row: BoardRow;
  onColdLedger: (hash: string, row: BoardRow) => void;
}) {
  const hash = field(row, 'url_hash');
  if (isTombstoneRow(row) && hash) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title={`Look up ${hash} in the cold tombstone ledger`}
        className="whitespace-nowrap"
        onClick={() => onColdLedger(hash, row)}
      >
        Cold ledger
      </Button>
    );
  }
  const link = primaryLink(row);
  if (link) {
    return (
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        title={link}
        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ArrowUpRight size={12} aria-hidden="true" className="shrink-0" />
        Official
      </a>
    );
  }
  return <span className={MUTED_CELL_CLASS}>—</span>;
}

export function BoardsPage() {
  const [boards, setBoards] = useState<BoardTab[]>([]);
  const [dataTs, setDataTs] = useState<number | null>(null);
  const [hasData, setHasData] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState(DEFAULT_TAB);
  const [filters, setFilters] = useState<BoardsFilters>(EMPTY_BOARDS_FILTERS);
  const [channelOptions, setChannelOptions] = useState<string[]>([]);

  const [tombstoneOpen, setTombstoneOpen] = useState(false);
  const [tombstoneSub, setTombstoneSub] = useState('');
  const [tombstoneBody, setTombstoneBody] = useState<TombstoneBodyState>({ kind: 'loading' });

  const { reportSuccess, reportFailure } = useLiveStatus();
  const filtersRef = useRef<BoardsFilters>(EMPTY_BOARDS_FILTERS);
  const requestSeqRef = useRef(0);
  const channelOptionsRef = useRef<Set<string>>(new Set());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tombstoneTokenRef = useRef(0);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  // SSR-safe tab restore: read localStorage after mount (the server render
  // and hydration render both use the default tab, avoiding a mismatch).
  useEffect(() => {
    setActiveTab(readStoredTab());
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  async function refreshWith(activeFilters: BoardsFilters): Promise<void> {
    const seq = ++requestSeqRef.current;
    try {
      const data = await ZodApi.boards(
        buildBoardsParams(activeFilters) as unknown as BoardsParams,
      );
      if (seq !== requestSeqRef.current) return;
      const nextBoards = Array.isArray(data.boards) ? data.boards : [];
      setBoards(nextBoards);
      setDataTs(data.ts || Date.now());
      setHasData(true);
      setLoadError('');
      // Port of vanilla `collectChannels`: options accumulate across fetches.
      for (const board of nextBoards) {
        for (const row of board.rows || []) {
          const channel = field(row, 'bucket_channel');
          if (channel) channelOptionsRef.current.add(channel);
        }
      }
      setChannelOptions([...channelOptionsRef.current].sort((a, b) => a.localeCompare(b)));
    } catch (error) {
      if (seq !== requestSeqRef.current) return;
      setLoadError(error instanceof Error ? error.message : String(error));
      // Rethrow so `usePolling` reports the failure to the live pill.
      throw error;
    }
  }

  async function refresh(): Promise<void> {
    await refreshWith(filtersRef.current);
  }

  usePolling(refresh, 30_000);

  function handleManualRefresh(activeFilters?: BoardsFilters): void {
    void (async () => {
      try {
        await refreshWith(activeFilters ?? filtersRef.current);
        reportSuccess();
      } catch {
        reportFailure();
      }
    })();
  }

  function refreshImmediately(next: BoardsFilters): void {
    setFilters(next);
    filtersRef.current = next;
    handleManualRefresh(next);
  }

  // Port of the vanilla 350ms debounce on prize/search `input` events.
  function refreshDebounced(next: BoardsFilters): void {
    setFilters(next);
    filtersRef.current = next;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      handleManualRefresh(filtersRef.current);
    }, 350);
  }

  function handleTextFilter(key: 'prizeMin' | 'prizeMax' | 'q') {
    return (changeEvent: ChangeEvent<HTMLInputElement>): void => {
      refreshDebounced({ ...filtersRef.current, [key]: changeEvent.target.value });
    };
  }

  function handleImmediateFilter(key: 'from' | 'to' | 'channel') {
    return (changeEvent: ChangeEvent<HTMLInputElement | HTMLSelectElement>): void => {
      refreshImmediately({ ...filtersRef.current, [key]: changeEvent.target.value });
    };
  }

  // Same setter the status select used: an immediate (non-debounced) refresh.
  function handleStatusChange(value: string): void {
    refreshImmediately({ ...filtersRef.current, status: value });
  }

  function handleClear(): void {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    refreshImmediately({ ...EMPTY_BOARDS_FILTERS });
  }

  function handleTabSelect(tab: string): void {
    setActiveTab(tab);
    storeTab(tab);
  }

  async function lookupTombstone(hash: string, row: BoardRow): Promise<void> {
    if (!hash) return;
    const token = ++tombstoneTokenRef.current;
    const activeElement = document.activeElement;
    lastFocusRef.current = activeElement instanceof HTMLElement ? activeElement : null;
    setTombstoneSub(field(row, 'title') || hash);
    setTombstoneBody({ kind: 'loading' });
    setTombstoneOpen(true);
    try {
      const data = await ZodApi.auditOlder(hash);
      if (token !== tombstoneTokenRef.current) return;
      setTombstoneBody({ kind: 'ready', tombstone: data ? data.tombstone : null });
    } catch (error) {
      if (token !== tombstoneTokenRef.current) return;
      setTombstoneBody({
        kind: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  function handleTombstoneOpenChange(open: boolean): void {
    if (!open) tombstoneTokenRef.current += 1;
    setTombstoneOpen(open);
  }

  const filtered = Object.keys(buildBoardsParams(filters)).length > 0;
  const counts = new Map(boards.map((board) => [board.tab, board.count]));
  const currentBoard = boards.find((board) => board.tab === activeTab) || null;

  // Port of vanilla `allRows` (dedupe by url_hash || id || title).
  const seen = new Map<string, BoardRow>();
  boards.forEach((board, boardIndex) => {
    (board.rows || []).forEach((row, rowIndex) => {
      const key = String(row.url_hash || row.id || row.title || `row-${boardIndex}-${rowIndex}`);
      if (!seen.has(key)) seen.set(key, row);
    });
  });
  const allRows = [...seen.values()];
  const routed = allRows.filter((row) => field(row, 'status') === 'routed').length;
  const audited = allRows.filter((row) => field(row, 'status') === 'audited').length;
  const rejected = allRows.filter((row) => {
    const status = field(row, 'status');
    return status === 'rejected' || status === 'tombstoned';
  }).length;
  const distinctChannels = new Set(
    allRows.map((row) => field(row, 'bucket_channel')).filter(Boolean),
  ).size;

  const statItems = [
    {
      icon: LayoutGrid,
      value: fmtNumber(allRows.length),
      label: 'Opportunities',
      sub: filtered ? 'matching current filters' : 'in the board window',
      note: 'window',
    },
    {
      icon: Send,
      value: fmtNumber(routed),
      label: 'Routed',
      sub: 'posted to Discord',
      note: 'delivered',
    },
    {
      icon: Search,
      value: fmtNumber(audited),
      label: 'Audited',
      sub: 'passed the gate, not routed',
      note: 'verified',
    },
    {
      icon: Shield,
      value: fmtNumber(rejected),
      label: 'Rejected',
      sub: 'rejected or tombstoned',
      note: 'audit',
    },
    {
      icon: Route,
      value: fmtNumber(distinctChannels),
      label: 'Channels',
      sub: 'distinct routing targets',
      note: 'routes',
    },
  ];

  const updatedLabel = loadError
    ? 'Last refresh failed'
    : hasData
      ? `Updated ${fmtTime(new Date(dataTs || Date.now()).toISOString())}${filtered ? ' · filtered' : ''}`
      : 'Waiting for a snapshot…';

  const tableSub = !hasData
    ? 'Active and upcoming, plus the last seven days.'
    : currentBoard
      ? `${currentBoard.rows.length} ${currentBoard.rows.length === 1 ? 'row' : 'rows'} · ${currentBoard.window}${filtered ? ' · filtered' : ''}`
      : 'Active and upcoming, plus the last seven days.';

  return (
    <div className="space-y-4 p-4 sm:p-5">
      {!hasData && !loadError ? (
        <LoadingState label="Reading opportunity boards…" />
      ) : loadError && !hasData ? (
        <ErrorState title="Boards unavailable" detail={loadError} />
      ) : (
        <StatStrip items={statItems} />
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex w-full flex-col gap-1.5">
          <span className={FIELD_LABEL_CLASS}>Status</span>
          <FilterPills
            label="Status"
            options={STATUS_OPTIONS}
            value={filters.status ?? ''}
            onChange={handleStatusChange}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex w-[190px] flex-col gap-1.5">
            <label htmlFor="f-from" className={FIELD_LABEL_CLASS}>
              From
            </label>
            <Input
              id="f-from"
              type="datetime-local"
              value={filters.from ?? ''}
              onChange={handleImmediateFilter('from')}
            />
          </div>
          <div className="flex w-[190px] flex-col gap-1.5">
            <label htmlFor="f-to" className={FIELD_LABEL_CLASS}>
              To
            </label>
            <Input
              id="f-to"
              type="datetime-local"
              value={filters.to ?? ''}
              onChange={handleImmediateFilter('to')}
            />
          </div>
          <div className="flex w-40 flex-col gap-1.5">
            <label htmlFor="f-channel" className={FIELD_LABEL_CLASS}>
              Channel
            </label>
            <NativeSelect
              id="f-channel"
              className="w-full"
              value={filters.channel ?? ''}
              onChange={handleImmediateFilter('channel')}
            >
              <option value="">All channels</option>
              {channelOptions.map((channel) => (
                <option key={channel} value={channel}>
                  {channel}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex w-[110px] flex-col gap-1.5">
            <label htmlFor="f-prize-min" className={FIELD_LABEL_CLASS}>
              Prize min ₹
            </label>
            <Input
              id="f-prize-min"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              placeholder="0"
              value={filters.prizeMin ?? ''}
              onChange={handleTextFilter('prizeMin')}
            />
          </div>
          <div className="flex w-[110px] flex-col gap-1.5">
            <label htmlFor="f-prize-max" className={FIELD_LABEL_CLASS}>
              Prize max ₹
            </label>
            <Input
              id="f-prize-max"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              placeholder="Any"
              value={filters.prizeMax ?? ''}
              onChange={handleTextFilter('prizeMax')}
            />
          </div>
          <div className="flex min-w-[180px] flex-1 flex-col gap-1.5">
            <label htmlFor="f-q" className={FIELD_LABEL_CLASS}>
              Search
            </label>
            <Input
              id="f-q"
              type="search"
              placeholder="Title or organizer…"
              value={filters.q ?? ''}
              onChange={handleTextFilter('q')}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{updatedLabel}</span>
          <Button type="button" id="board-reset" variant="ghost" size="sm" onClick={handleClear}>
            <X size={13} aria-hidden="true" />
            Clear
          </Button>
          <Button
            type="button"
            id="board-refresh"
            variant="ghost"
            size="sm"
            onClick={() => handleManualRefresh()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <section className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">Opportunity boards</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{tableSub}</p>
          </div>
          <div
            role="tablist"
            aria-label="Opportunity boards"
            className="flex max-w-full flex-wrap items-center gap-1 overflow-x-auto rounded-[13px] bg-muted p-1"
          >
            {TAB_DEFS.map((def) => {
              const active = def.tab === activeTab;
              return (
                <button
                  key={def.tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-tab={def.tab}
                  onClick={() => handleTabSelect(def.tab)}
                  className={cn(
                    'inline-flex h-[31px] shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
                    active
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {def.label}
                  <span
                    className={cn(
                      'min-w-[18px] rounded-full px-1.5 py-0.5 text-center text-[9px] font-bold tabular-nums',
                      active
                        ? 'bg-muted text-foreground'
                        : 'bg-background/60 text-muted-foreground',
                    )}
                  >
                    {fmtNumber(counts.get(def.tab) || 0)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Opportunity</TableHead>
              <TableHead>Pipeline</TableHead>
              <TableHead>Channel</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Prize</TableHead>
              <TableHead className="text-right">Deadline</TableHead>
              <TableHead className="text-right">Source</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!hasData && !loadError ? (
              <TableRow>
                <TableCell colSpan={7} className="py-7 text-center text-muted-foreground">
                  Reading boards…
                </TableCell>
              </TableRow>
            ) : !hasData && loadError ? (
              <TableRow>
                <TableCell colSpan={7} className="py-7 text-center text-muted-foreground">
                  Could not load boards: {loadError}
                </TableCell>
              </TableRow>
            ) : !currentBoard ? (
              <TableRow>
                <TableCell colSpan={7} className="py-7 text-center text-muted-foreground">
                  Unknown board tab.
                </TableCell>
              </TableRow>
            ) : !currentBoard.rows.length ? (
              <TableRow>
                <TableCell colSpan={7} className="py-7 text-center text-muted-foreground">
                  {filtered
                    ? 'No rows match these filters. Clear a filter to widen the view.'
                    : 'No opportunities in this board yet.'}
                </TableCell>
              </TableRow>
            ) : (
              currentBoard.rows.map((row, index) => {
                const pipeline = field(row, 'pipeline');
                const channel = field(row, 'bucket_channel');
                const status = field(row, 'status') || 'candidate';
                const deadline = field(row, 'end_date') || field(row, 'decided_at');
                const prize = row.prize_cash_inr;
                return (
                  <TableRow
                    key={`${field(row, 'url_hash') || field(row, 'id') || 'row'}-${index}`}
                  >
                    <TableCell>
                      <OpportunityCell row={row} />
                    </TableCell>
                    <TableCell>
                      <PipelineBadge
                        kind={pipeline === 'tombstone' ? 'events' : pipeline}
                        label={pipeline || '—'}
                      />
                    </TableCell>
                    <TableCell>
                      {channel ? (
                        <span className={CHANNEL_CHIP_CLASS}>{channel}</span>
                      ) : (
                        <span className={MUTED_CELL_CLASS}>—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge status={boardPillClass(status)} className="shrink-0 rounded-full">
                        {statusLabel(status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {prize === null || prize === undefined ? (
                        <span className={MUTED_CELL_CLASS}>—</span>
                      ) : (
                        fmtCurrency(prize)
                      )}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {deadline ? (
                        <span title={fmtDateTime(deadline)}>{fmtDate(deadline)}</span>
                      ) : (
                        <span className={MUTED_CELL_CLASS}>—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <SourceCell
                        row={row}
                        onColdLedger={(hash, openedRow) =>
                          void lookupTombstone(hash, openedRow)
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>

      <TombstoneSheet
        open={tombstoneOpen}
        onOpenChange={handleTombstoneOpenChange}
        sub={tombstoneSub}
        body={tombstoneBody}
        onCloseAutoFocus={(focusEvent) => {
          focusEvent.preventDefault();
          const target = lastFocusRef.current;
          if (target && typeof target.focus === 'function') target.focus();
        }}
      />
    </div>
  );
}
