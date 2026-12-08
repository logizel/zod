import { describe, expect, it } from 'vitest';
import { createNeonDbClient, NotFoundError } from './index.js';

interface QueryCall {
  sql: string;
  values?: unknown[];
}

function makeQuery(calls: QueryCall[], rows: any[] = []) {
  return async (sql: string, values?: unknown[]) => {
    calls.push({ sql, values });
    return { rows };
  };
}

describe('createNeonDbClient', () => {
  it('getFullList selects all rows from the collection table', async () => {
    const calls: QueryCall[] = [];
    const client = createNeonDbClient({ query: makeQuery(calls, [{ id: '1' }]) });
    const rows = await client.collection('opportunities').getFullList();
    expect(rows).toEqual([{ id: '1' }]);
    expect(calls[0]?.sql).toBe('SELECT * FROM opportunities');
  });

  it('getFullList applies sort', async () => {
    const calls: QueryCall[] = [];
    const client = createNeonDbClient({ query: makeQuery(calls) });
    await client.collection('agent_telemetry').getFullList({ sort: '-created' });
    expect(calls[0]?.sql).toContain('ORDER BY created DESC');
  });

  it('getList applies filter, sort, limit and offset', async () => {
    const calls: QueryCall[] = [];
    const client = createNeonDbClient({ query: makeQuery(calls, []) });
    await client.collection('machine_events').getList(2, 50, {
      sort: '-created',
      filter: 'event_type = "scheduler" && tool !~ "job.gateway-"',
    });
    expect(calls[0]?.sql).toBe(
      'SELECT COUNT(*)::int AS total FROM machine_events WHERE event_type = \'scheduler\' AND tool !~ \'job.gateway-\'',
    );
    expect(calls[1]?.sql).toBe(
      'SELECT * FROM machine_events WHERE event_type = \'scheduler\' AND tool !~ \'job.gateway-\' ORDER BY created DESC LIMIT 50 OFFSET 50',
    );
  });

  it('getList totalItems comes from the count query', async () => {
    const calls: QueryCall[] = [];
    const query = async (sql: string) => {
      if (sql.startsWith('SELECT COUNT')) return { rows: [{ total: 7 }] };
      return { rows: [] };
    };
    const client = createNeonDbClient({ query });
    const page = await client.collection('machine_events').getList(1, 10, {});
    expect(page.totalItems).toBe(7);
    expect(page.items).toEqual([]);
  });

  it('getFirstListItem filters by url_hash and throws NotFoundError when missing', async () => {
    const calls: QueryCall[] = [];
    const client = createNeonDbClient({ query: makeQuery(calls, [{ id: 'x' }]) });
    const row = await client.collection('tombstone_ledger').getFirstListItem("url_hash = 'abc'");
    expect(row).toEqual({ id: 'x' });
    expect(calls[0]?.sql).toBe("SELECT * FROM tombstone_ledger WHERE url_hash = 'abc' LIMIT 1");

    const client2 = createNeonDbClient({ query: makeQuery([], []) });
    await expect(
      client2.collection('tombstone_ledger').getFirstListItem("url_hash = 'missing'"),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('getFirstListItem accepts sort options (system gc marker lookup)', async () => {
    const calls: QueryCall[] = [];
    const client = createNeonDbClient({ query: makeQuery(calls, [{ id: 'm' }]) });
    await client.collection('agent_telemetry').getFirstListItem("slot = 'gc-last-success'", { sort: '-updated' });
    expect(calls[0]?.sql).toBe("SELECT * FROM agent_telemetry WHERE slot = 'gc-last-success' ORDER BY updated DESC LIMIT 1");
  });

  it('rejects unknown collections', () => {
    const client = createNeonDbClient({ query: makeQuery([]) });
    expect(() => client.collection('nope')).toThrow(/unknown collection/);
  });
});
