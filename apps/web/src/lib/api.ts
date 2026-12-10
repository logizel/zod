// Typed read-only API client — behaviour-identical port of the vanilla
// `public/assets/api.js` (GET only). Response types are imported type-only
// from the frozen handlers so no server code reaches the client bundle.

import type { BoardsResponse, Tombstone } from '@/handlers/boards';
import type { MachineEventsResponse } from '@/handlers/machine';
import type { OverviewResponse } from '@/handlers/overview';
import type { PoolsResponse } from '@/handlers/pools';
import type { SourcesResponse } from '@/handlers/sources';
import type { SystemResponse } from '@/handlers/system';

/** Query keys mirror `MachineEventsQuerySchema` (handlers/machine.ts) exactly. */
export type EventsParams = {
  cursor?: string;
  limit?: number;
  tool?: string;
  status?: string;
  pipeline?: string;
  provider?: string;
  model?: string;
  agent?: string;
  event_type?: string;
  trace_id?: string;
};

/** Query keys mirror `BoardsFilterSchema` (handlers/boards.ts) exactly. */
export type BoardsParams = {
  start_date?: string;
  end_date?: string;
  channel?: string;
  status?: string;
  prize_min?: number;
  prize_max?: number;
  q?: string;
};

/**
 * Shape of GET /api/telemetry rows (handlers/telemetry.ts row mapping).
 * The handler exports no response type, so it is defined locally.
 */
export type TelemetryResponse = {
  ts: number;
  rows: Array<{
    id: string;
    created: string;
    slot: string;
    provider: string;
    model: string;
    step: string;
    url: string;
    status: string;
    duration_ms: number | null;
    detail: string;
  }>;
};

/**
 * Shape of GET /api/audit/older (handleAuditOlder in handlers/boards.ts):
 * the handler sends exactly `{ tombstone }` — no `ts` field.
 */
export type AuditOlderResponse = {
  tombstone: Tombstone | null;
};

type ParamValue = string | number | null | undefined;

async function get<T>(
  path: string,
  params?: Record<string, ParamValue>,
): Promise<T> {
  const search = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  const url = query ? `${path}?${query}` : path;

  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { error?: unknown } | null;
      if (body && body.error) message = String(body.error);
    } catch {
      /* non-JSON error body */
    }
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  return (await response.json()) as T;
}

export const ZodApi = {
  overview: (): Promise<OverviewResponse> => get<OverviewResponse>('/api/overview'),
  events: (params?: EventsParams): Promise<MachineEventsResponse> =>
    get<MachineEventsResponse>('/api/machine/events', params),
  pools: (): Promise<PoolsResponse> => get<PoolsResponse>('/api/pools'),
  sources: (): Promise<SourcesResponse> => get<SourcesResponse>('/api/sources'),
  system: (): Promise<SystemResponse> => get<SystemResponse>('/api/system'),
  boards: (params?: BoardsParams): Promise<BoardsResponse> =>
    get<BoardsResponse>('/api/boards', params),
  telemetry: (): Promise<TelemetryResponse> => get<TelemetryResponse>('/api/telemetry'),
  auditOlder: (urlHash: string): Promise<AuditOlderResponse> =>
    get<AuditOlderResponse>('/api/audit/older', { url_hash: urlHash }),
};
