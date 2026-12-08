import { afterEach, describe, expect, it } from 'vitest';
import { setDbClientForTests, resetDbClientForTests } from './lib/db';
import { createNeonDbClient } from '@zod/neon-db';
import { GET as boardsGET } from './app/api/boards/route';
import { GET as telemetryGET } from './app/api/telemetry/route';
import { GET as eventsGET } from './app/api/machine/events/route';
import { GET as overviewGET } from './app/api/overview/route';
import { GET as poolsGET } from './app/api/pools/route';
import { GET as sourcesGET } from './app/api/sources/route';
import { GET as systemGET } from './app/api/system/route';
import { GET as auditOlderGET } from './app/api/audit/older/route';

function stubQuery(rows: any[] = []) {
  return async () => ({ rows });
}

function throwingQuery() {
  return async () => {
    throw new Error('db down');
  };
}

const machineRow = {
  id: 'e1',
  created: '2026-12-01T00:00:00.000Z',
  trace_id: 't1',
  agent: 'agent-1',
  pipeline: 'events',
  event_type: 'scheduler',
  tool: 'job.test',
  provider: 'groq',
  model: 'gpt-oss-120b',
  step: 'run',
  status: 'ok',
  duration_ms: null,
  url: '',
  input_summary: '',
  output_summary: '',
  detail: '',
  baton_to: '',
  meta: {},
};

const tombstoneRow = {
  url_hash: 'https://example.com/x',
  fingerprint: 'fp-1',
  terminal_status: 'rejected',
  source: 'example',
  decided_at: '2026-12-01T00:00:00.000Z',
};

describe('api route handlers (stubbed db)', () => {
  afterEach(() => {
    resetDbClientForTests();
  });

  it('/api/boards returns boards JSON', async () => {
    setDbClientForTests(createNeonDbClient({ query: stubQuery([]) }));
    const res = await boardsGET(new Request('http://localhost/api/boards'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.boards)).toBe(true);
    expect(typeof body.count).toBe('number');
    expect(typeof body.ts).toBe('number');
  });

  it('/api/telemetry returns ts + rows', async () => {
    setDbClientForTests(createNeonDbClient({ query: stubQuery([]) }));
    const res = await telemetryGET(new Request('http://localhost/api/telemetry'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('ts');
    expect(Array.isArray(body.rows)).toBe(true);
  });

  it.each([
    ['/api/machine/events', eventsGET],
    ['/api/overview', overviewGET],
    ['/api/pools', poolsGET],
    ['/api/sources', sourcesGET],
    ['/api/system', systemGET],
  ])('%s returns 200 JSON', async (path, get) => {
    setDbClientForTests(createNeonDbClient({ query: stubQuery([]) }));
    const res = await get(new Request(`http://localhost${path}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.ts).toBe('number');
  });

  it('/api/machine/events returns events and null nextCursor when fewer than limit', async () => {
    setDbClientForTests(
      createNeonDbClient({ query: stubQuery([machineRow]) }),
    );
    const res = await eventsGET(new Request('http://localhost/api/machine/events'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.events).toHaveLength(1);
    expect(body.nextCursor).toBeNull();
  });

  it('/api/machine/events sets nextCursor to oldest event created when limit reached', async () => {
    setDbClientForTests(
      createNeonDbClient({ query: stubQuery([machineRow]) }),
    );
    const res = await eventsGET(
      new Request('http://localhost/api/machine/events?limit=1'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.events).toHaveLength(1);
    expect(body.nextCursor).toBe('2026-12-01T00:00:00.000Z');
  });

  it('/api/machine/events with invalid limit returns 400 with issues', async () => {
    setDbClientForTests(createNeonDbClient({ query: stubQuery([]) }));
    const res = await eventsGET(new Request('http://localhost/api/machine/events?limit=0'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('invalid query parameters');
    expect(Array.isArray(body.issues)).toBe(true);
  });

  it('/api/audit/older without url_hash returns 400', async () => {
    setDbClientForTests(createNeonDbClient({ query: stubQuery([]) }));
    const res = await auditOlderGET(new Request('http://localhost/api/audit/older'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('url_hash required');
  });

  it('/api/audit/older returns the tombstone for a known url_hash', async () => {
    setDbClientForTests(
      createNeonDbClient({ query: stubQuery([tombstoneRow]) }),
    );
    const res = await auditOlderGET(
      new Request('http://localhost/api/audit/older?url_hash=' + encodeURIComponent('https://example.com/x')),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tombstone.url_hash).toBe('https://example.com/x');
    expect(body.tombstone.fingerprint).toBe('fp-1');
  });

  it('/api/audit/older returns 503 when the db query fails', async () => {
    setDbClientForTests(createNeonDbClient({ query: throwingQuery() }));
    const res = await auditOlderGET(
      new Request('http://localhost/api/audit/older?url_hash=x'),
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe('upstream unavailable');
  });

  it('/api/audit/older returns tombstone null for an unknown url_hash', async () => {
    setDbClientForTests(createNeonDbClient({ query: stubQuery([]) }));
    const res = await auditOlderGET(
      new Request('http://localhost/api/audit/older?url_hash=missing'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tombstone).toBeNull();
  });

  it.each([
    ['/api/telemetry', telemetryGET],
    ['/api/machine/events', eventsGET],
    ['/api/overview', overviewGET],
    ['/api/pools', poolsGET],
    ['/api/sources', sourcesGET],
    ['/api/system', systemGET],
  ])('%s returns 503 when the db query fails', async (path, get) => {
    setDbClientForTests(createNeonDbClient({ query: throwingQuery() }));
    const res = await get(new Request(`http://localhost${path}`));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe('upstream unavailable');
  });
});
