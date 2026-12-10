// Dashboard formatting helpers — typed port of the vanilla formatters in
// apps/web/public/assets/shell.js (PAGE_META/STAGES + formatting section),
// minus `esc` (React escapes by default).

import type { OverviewStage } from '../handlers/overview';

export type PillVariant =
  | 'ok'
  | 'active'
  | 'start'
  | 'error'
  | 'cooldown'
  | 'skip'
  | 'neutral';

export type PipelineKind = 'events' | 'jobs' | 'loot' | 'local' | 'social' | 'other';

export type PageKey =
  | 'overview'
  | 'flow'
  | 'glass'
  | 'pools'
  | 'boards'
  | 'audit'
  | 'sources'
  | 'system';

export type PageMeta = {
  title: string;
  description: string;
  mode: 'stream' | 'poll';
  pollMs?: number;
};

export const PAGE_META: Record<PageKey, PageMeta> = {
  overview: {
    title: 'Overview',
    description: 'A quiet, live view of the swarm — stages, slots, and the last calls it made.',
    mode: 'stream',
    pollMs: 15000,
  },
  flow: {
    title: 'Pipeline Flow',
    description: 'Every candidate between discovery and Discord, one column per stage.',
    mode: 'poll',
    pollMs: 10000,
  },
  glass: {
    title: 'Machine Glass',
    description: 'Every fetch, sanitize, audit, baton-pass, and delivery — as it happens.',
    mode: 'stream',
    // Manual/cursor only — no poll interval.
  },
  pools: {
    title: 'Pool Health',
    description: 'Free-tier model buckets, cooldowns, and today’s call budget.',
    mode: 'poll',
    pollMs: 10000,
  },
  boards: {
    title: 'Boards',
    description: 'Verified opportunities grouped by the channels they route to.',
    mode: 'poll',
    pollMs: 30000,
  },
  audit: {
    title: 'Audit & Rejection',
    description: 'What the swarm refused, why it refused it, and the cold tombstone ledger.',
    mode: 'poll',
    pollMs: 15000,
  },
  sources: {
    title: 'Sources',
    description: 'Adapter health: last poll, candidates found, fetch mode, and last error.',
    mode: 'poll',
    pollMs: 30000,
  },
  system: {
    title: 'System',
    description: 'Runtime, retention, SSE viewers, and the scheduler heartbeat.',
    mode: 'poll',
    pollMs: 5000,
  },
};

export const STAGE_META: Record<OverviewStage, { label: string; hint: string }> = {
  queued: { label: 'Queued', hint: 'Waiting for a worker' },
  fetching: { label: 'Fetching', hint: 'Fetch + sanitize' },
  auditing: { label: 'Auditing', hint: 'LLM audit' },
  routing: { label: 'Routing', hint: 'Gate + channel' },
  delivered: { label: 'Delivered', hint: 'Posted to Discord' },
};

// ---------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------

function parseMs(iso?: string | null): number | null {
  const ms = Date.parse(String(iso || ''));
  return Number.isFinite(ms) ? ms : null;
}

function humanSpan(ms: number): string {
  const seconds = Math.round(Math.abs(ms) / 1000);
  if (seconds < 10) return 'just now';
  if (seconds < 60) return seconds + 's';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + 'm';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + 'h ' + (minutes % 60) + 'm';
  const days = Math.floor(hours / 24);
  return days + 'd';
}

export function timeAgo(iso?: string | null): string {
  const ms = parseMs(iso);
  if (ms === null) return '—';
  const diff = Date.now() - ms;
  if (diff >= 0) return humanSpan(diff) + ' ago';
  return 'in ' + humanSpan(diff);
}

export function elapsed(iso?: string | null): string {
  const ms = parseMs(iso);
  if (ms === null) return '—';
  const seconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes >= 60) {
    return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm';
  }
  return minutes + ':' + String(rest).padStart(2, '0');
}

export function fmtDuration(ms?: number | null): string {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—';
  const value = Number(ms);
  if (value < 1000) return Math.round(value) + ' ms';
  if (value < 60_000) {
    return (value / 1000).toFixed(value < 10_000 ? 1 : 0) + ' s';
  }
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.round((value % 60_000) / 1000);
  return minutes + 'm ' + seconds + 's';
}

const numberFmt = new Intl.NumberFormat('en-IN');
const currencyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});
const timeFmt = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  timeZone: 'Asia/Kolkata',
});

export function fmtNumber(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  const number = Number(v);
  return Number.isFinite(number) ? numberFmt.format(number) : '—';
}

export function fmtCurrency(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  const number = Number(v);
  return Number.isFinite(number) ? '₹' + currencyFmt.format(number) : '—';
}

export function fmtDate(iso?: string | null): string {
  const ms = parseMs(iso);
  return ms === null ? '—' : dateFmt.format(ms);
}

export function fmtDateTime(iso?: string | null): string {
  const ms = parseMs(iso);
  return ms === null ? '—' : dateTimeFmt.format(ms);
}

export function fmtTime(iso?: string | null): string {
  const ms = parseMs(iso);
  return ms === null ? '—' : timeFmt.format(ms);
}

// ---------------------------------------------------------------------
// Status + pipeline vocabulary
// ---------------------------------------------------------------------

const PILL_ALIASES: Record<string, PillVariant> = {
  start: 'start',
  active: 'active',
  ok: 'ok',
  done: 'ok',
  error: 'error',
  skip: 'skip',
  cooldown: 'cooldown',
  ready: 'ok',
  '60s-cooldown': 'cooldown',
  'daily-cap': 'error',
};

const STATUS_LABELS: Record<string, string> = {
  start: 'start',
  active: 'active',
  ok: 'ok',
  done: 'done',
  error: 'error',
  skip: 'skip',
  cooldown: 'cooldown',
  ready: 'ready',
  '60s-cooldown': 'cooldown',
  'daily-cap': 'daily cap',
};

export function pillClass(status?: string | null): PillVariant {
  return PILL_ALIASES[String(status || '').toLowerCase()] || 'neutral';
}

export function statusLabel(status?: string | null): string {
  const key = String(status || '').toLowerCase();
  return STATUS_LABELS[key] || String(status || '—');
}

const PIPELINE_KINDS: ReadonlySet<PipelineKind> = new Set([
  'events',
  'jobs',
  'loot',
  'local',
  'social',
]);

export function pipelineClass(p?: string | null): PipelineKind {
  const kind = String(p || '').toLowerCase() as PipelineKind;
  return PIPELINE_KINDS.has(kind) ? kind : 'other';
}

export function hostOf(url?: string | null): string {
  try {
    return new URL(String(url)).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
