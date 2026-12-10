// Boards filter → query params — port of vanilla `buildParams` in
// `apps/web/public/boards.html`. Emits only the keys declared by
// `BoardsFilterSchema` (handlers/boards.ts), skipping empties: datetime-local
// from/to values are normalized to ISO (unparseable values are skipped, as
// vanilla did), the search query is trimmed, and every other value passes
// through trimmed.

export type BoardsFilters = {
  from?: string;
  to?: string;
  channel?: string;
  status?: string;
  prizeMin?: string;
  prizeMax?: string;
  q?: string;
};

export const EMPTY_BOARDS_FILTERS: BoardsFilters = {
  from: '',
  to: '',
  channel: '',
  status: '',
  prizeMin: '',
  prizeMax: '',
  q: '',
};

function isoDateOrSkip(value: string | undefined): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function buildBoardsParams(filters: BoardsFilters): Record<string, string> {
  const params: Record<string, string> = {};

  const startDate = isoDateOrSkip(filters.from);
  if (startDate) params.start_date = startDate;

  const endDate = isoDateOrSkip(filters.to);
  if (endDate) params.end_date = endDate;

  if (filters.channel?.trim()) params.channel = filters.channel.trim();
  if (filters.status?.trim()) params.status = filters.status.trim();
  if (filters.prizeMin?.trim()) params.prize_min = filters.prizeMin.trim();
  if (filters.prizeMax?.trim()) params.prize_max = filters.prizeMax.trim();
  if (filters.q?.trim()) params.q = filters.q.trim();

  return params;
}
