import { describe, expect, it } from 'vitest';

import { buildBoardsParams, type BoardsFilters } from './boards-params';

const EMPTY_FILTERS: BoardsFilters = {
  from: '',
  to: '',
  channel: '',
  status: '',
  prizeMin: '',
  prizeMax: '',
  q: '',
};

describe('buildBoardsParams', () => {
  it('emits nothing for empty filters', () => {
    expect(buildBoardsParams(EMPTY_FILTERS)).toEqual({});
    expect(buildBoardsParams({})).toEqual({});
  });

  it('emits prize range and status under the BoardsFilterSchema keys', () => {
    expect(
      buildBoardsParams({
        ...EMPTY_FILTERS,
        status: 'audited',
        prizeMin: '50000',
        prizeMax: '200000',
      }),
    ).toEqual({
      status: 'audited',
      prize_min: '50000',
      prize_max: '200000',
    });
  });

  it('skips blank and whitespace-only strings', () => {
    expect(
      buildBoardsParams({
        from: '  ',
        to: '',
        channel: ' ',
        status: '',
        prizeMin: '  ',
        prizeMax: '',
        q: '   ',
      }),
    ).toEqual({});
  });

  it('passes a date range through as start_date/end_date ISO strings', () => {
    expect(
      buildBoardsParams({
        ...EMPTY_FILTERS,
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-31T23:59:59.000Z',
      }),
    ).toEqual({
      start_date: '2026-12-01T00:00:00.000Z',
      end_date: '2026-12-31T23:59:59.000Z',
    });
  });

  it('emits channel and a trimmed search query, and no other keys', () => {
    const params = buildBoardsParams({
      ...EMPTY_FILTERS,
      channel: 'discord-1lakh',
      q: '  hackathon  ',
    });

    expect(params).toEqual({ channel: 'discord-1lakh', q: 'hackathon' });
    expect(Object.keys(params).sort()).toEqual(['channel', 'q']);
  });

  it('skips an unparseable date instead of emitting an invalid datetime', () => {
    expect(
      buildBoardsParams({ ...EMPTY_FILTERS, from: 'not-a-date', to: '2026-12-31T00:00:00.000Z' }),
    ).toEqual({ end_date: '2026-12-31T00:00:00.000Z' });
  });
});
