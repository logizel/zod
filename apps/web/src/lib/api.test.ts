import { afterEach, describe, expect, it, vi } from 'vitest';
import { ZodApi } from './api';

// Exact param names mirrored from the frozen handler schemas:
// - MachineEventsQuerySchema (src/handlers/machine.ts): cursor, limit, tool,
//   status, pipeline, provider, model, agent, event_type, trace_id
// - BoardsFilterSchema (src/handlers/boards.ts): start_date, end_date,
//   channel, status, prize_min, prize_max, q

type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

function stubFetch(impl: (url: string, init?: RequestInit) => unknown): FetchMock {
  const mock = vi.fn<typeof fetch>(async (input: RequestInfo | URL, init?: RequestInit) => {
    return impl(String(input), init) as Response;
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

function okJson(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  };
}

function errorJson(body: unknown, status = 503) {
  return {
    ok: false,
    status,
    json: async () => body,
  };
}

function calledUrl(mock: FetchMock): string {
  return String(mock.mock.calls[0]?.[0]);
}

function calledInit(mock: FetchMock): RequestInit | undefined {
  return mock.mock.calls[0]?.[1] as RequestInit | undefined;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ZodApi paths', () => {
  it('overview() calls /api/overview with no query string', async () => {
    const body = { ts: 1, stages: {}, counts: {}, stats: {} };
    const mock = stubFetch(() => okJson(body));

    await expect(ZodApi.overview()).resolves.toEqual(body);
    expect(calledUrl(mock)).toBe('/api/overview');
  });

  it('pools(), sources(), system() and telemetry() call their endpoints', async () => {
    const mock = stubFetch(() => okJson({ ts: 1 }));

    await ZodApi.pools();
    expect(calledUrl(mock)).toBe('/api/pools');

    await ZodApi.sources();
    expect(String(mock.mock.calls[1]?.[0])).toBe('/api/sources');

    await ZodApi.system();
    expect(String(mock.mock.calls[2]?.[0])).toBe('/api/system');

    await ZodApi.telemetry();
    expect(String(mock.mock.calls[3]?.[0])).toBe('/api/telemetry');
  });

  it('sends Accept: application/json', async () => {
    const mock = stubFetch(() => okJson({ ts: 1 }));

    await ZodApi.overview();

    expect(calledInit(mock)?.headers).toMatchObject({ Accept: 'application/json' });
  });
});

describe('ZodApi.events params (MachineEventsQuerySchema keys)', () => {
  it('events({limit: 8, tool: ""}) skips the empty tool', async () => {
    const mock = stubFetch(() => okJson({ ts: 1, events: [], nextCursor: null }));

    await ZodApi.events({ limit: 8, tool: '' });

    expect(calledUrl(mock)).toBe('/api/machine/events?limit=8');
  });

  it('events({trace_id: "t1", limit: 200}) retains both params', async () => {
    const mock = stubFetch(() => okJson({ ts: 1, events: [], nextCursor: null }));

    await ZodApi.events({ trace_id: 't1', limit: 200 });

    const url = new URL(calledUrl(mock), 'http://localhost');
    expect(url.pathname).toBe('/api/machine/events');
    expect(Object.fromEntries(url.searchParams.entries())).toEqual({
      trace_id: 't1',
      limit: '200',
    });
  });

  it('skips undefined values', async () => {
    const mock = stubFetch(() => okJson({ ts: 1, events: [], nextCursor: null }));

    await ZodApi.events({ limit: 8, tool: undefined, status: undefined });

    expect(calledUrl(mock)).toBe('/api/machine/events?limit=8');
  });
});

describe('ZodApi.boards params (BoardsFilterSchema keys)', () => {
  it('boards({status: "routed"}) uses the schema field name verbatim', async () => {
    const mock = stubFetch(() => okJson({ boards: [], count: 0, ts: 1 }));

    await ZodApi.boards({ status: 'routed' });

    expect(calledUrl(mock)).toBe('/api/boards?status=routed');
  });

  it('serialises prize range and date range under schema keys', async () => {
    const mock = stubFetch(() => okJson({ boards: [], count: 0, ts: 1 }));

    await ZodApi.boards({
      start_date: '2026-12-01T00:00:00.000Z',
      end_date: '2026-12-10T00:00:00.000Z',
      prize_min: 100000,
      prize_max: 500000,
      q: 'hack',
    });

    const url = new URL(calledUrl(mock), 'http://localhost');
    expect(Object.fromEntries(url.searchParams.entries())).toEqual({
      start_date: '2026-12-01T00:00:00.000Z',
      end_date: '2026-12-10T00:00:00.000Z',
      prize_min: '100000',
      prize_max: '500000',
      q: 'hack',
    });
  });
});

describe('ZodApi.auditOlder', () => {
  it('calls /api/audit/older with url_hash', async () => {
    const body = { tombstone: null };
    const mock = stubFetch(() => okJson(body));

    await expect(ZodApi.auditOlder('abc123')).resolves.toEqual(body);
    expect(calledUrl(mock)).toBe('/api/audit/older?url_hash=abc123');
  });
});

describe('ZodApi response handling', () => {
  it('returns parsed JSON on OK (passthrough)', async () => {
    const body = { ts: 42, events: [{ id: 'e1' }], nextCursor: null };
    stubFetch(() => okJson(body));

    await expect(ZodApi.events({ limit: 1 })).resolves.toEqual(body);
  });

  it('rejects with the server error message on non-OK', async () => {
    stubFetch(() => errorJson({ error: 'upstream unavailable' }, 503));

    await expect(ZodApi.overview()).rejects.toThrowError('upstream unavailable');
  });

  it('falls back to HTTP status when the error body is not JSON', async () => {
    stubFetch(() => ({
      ok: false,
      status: 503,
      json: async () => {
        throw new SyntaxError('not json');
      },
    }));

    await expect(ZodApi.overview()).rejects.toThrowError('HTTP 503');
  });
});
