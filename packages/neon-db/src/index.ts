// @zod/neon-db: PocketBase-compatible data access over Neon (Postgres).
//
// Implements the subset of the PocketBase JS SDK surface used by the bot,
// scheduler, and dashboard route handlers:
//   collection(name).getFullList(options?)
//   collection(name).getList(page, perPage, options?)
//   collection(name).getFirstListItem(filter?, options?)
// plus the same filter language the PB SDK accepts (field = 'x', !=, >, <, ~, !~; joined by &&) and sort specifiers ('field' / '-field').

import { randomUUID } from 'node:crypto';

export type Queryable = (text: string, values?: unknown[]) => Promise<{ rows: any[] }>;

export interface ListOptions {
  sort?: string;
  filter?: string;
}

export interface GetFirstListItemOptions {
  sort?: string;
}

export interface CollectionHandle {
  getFullList(options?: { sort?: string }): Promise<any[]>;
  getList(page: number, perPage: number, options?: ListOptions): Promise<{ items: any[]; totalItems: number }>;
  getFirstListItem(filter?: string, options?: GetFirstListItemOptions): Promise<any>;
  create(data: Record<string, unknown>): Promise<any>;
  update(id: string, data: Record<string, unknown>): Promise<void>;
  getOne(id: string): Promise<any>;
  delete(id: string): Promise<boolean>;
}

/** Error thrown by getFirstListItem when no row matches (PB parity: status 404). */
export class NotFoundError extends Error {
  status = 404;
  constructor(message = 'record not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

const TABLE_NAMES: Record<string, string> = {
  opportunities: 'opportunities',
  agent_telemetry: 'agent_telemetry',
  machine_events: 'machine_events',
  task_scratchpad: 'task_scratchpad',
  tombstone_ledger: 'tombstone_ledger',
  taste_rules: 'taste_rules',
  discord_inbox: 'discord_inbox',
};

function unquote(value: string): string {
  const trimmed = value.trim();
  // Unquoted boolean/numeric literals (e.g. `bookmark = true`,
  // `deadlines.tba = true`) pass through; callers compare textually.
  if (trimmed === 'true' || trimmed === 'false' || /^-?\d+(\.\d+)?$/.test(trimmed)) {
    return trimmed;
  }
  const match = /^(['"])(.*)\1$/.exec(trimmed);
  if (!match) throw new Error(`invalid literal: ${value}`);
  let inner = match[2];
  if (match[1] === '"') {
    // Double-quoted PB literals escape backslashes and double quotes.
    inner = inner.replace(/\\(["\\])/g, '$1');
  } else {
    // Single-quoted SQL literals escape a single quote by doubling it.
    inner = inner.replace(/''/g, "'");
  }
  return inner;
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function encodeValue(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') return sqlLiteral(JSON.stringify(value));
  return sqlLiteral(String(value));
}

function parseFilter(filter: string): string[] {
  return filter.split('&&').map((part) => part.trim()).filter((part) => part.length > 0);
}

function fieldSql(field: string): string {
  const dot = field.indexOf('.');
  if (dot === -1) return field;
  const root = field.slice(0, dot);
  const key = field.slice(dot + 1);
  return `(${root} ->> ${sqlLiteral(key)})`;
}

function buildCondition(field: string, op: string, value: string): string {
  const col = fieldSql(field);
  switch (op) {
    case '=':
      return `${col} = ${sqlLiteral(unquote(value))}`;
    case '!=':
      return `${col} != ${sqlLiteral(unquote(value))}`;
    case '>':
      return `${col} > ${sqlLiteral(unquote(value))}`;
    case '<':
      return `${col} < ${sqlLiteral(unquote(value))}`;
    case '~':
      return `${col} ~ ${sqlLiteral(unquote(value))}`;
    case '!~':
      return `${col} !~ ${sqlLiteral(unquote(value))}`;
    default:
      throw new Error(`unsupported operator: ${op}`);
  }
}

function parseFilterToSql(filter: string): string {
  return parseFilter(filter)
    .map((part) => {
      const match = /^(.*?)\s*(>=|<=|!=|=|>|<|~|!~)\s*(.+)$/.exec(part);
      if (!match) throw new Error(`unsupported filter part: ${part}`);
      return buildCondition(match[1].trim(), match[2], match[3]);
    })
    .join(' AND ');
}

function parseSort(sort: string | undefined): string {
  if (!sort) return '';
  const descending = sort.startsWith('-');
  const field = descending ? sort.slice(1) : sort;
  return ` ORDER BY ${field} ${descending ? 'DESC' : 'ASC'}`;
}

export function createNeonDbClient(options: { query: Queryable }): {
  collection: (name: string) => CollectionHandle;
} {
  const query = options.query;
  const collection = (name: string): CollectionHandle => {
    const table = TABLE_NAMES[name];
    if (!table) throw new Error(`unknown collection: ${name}`);

    const run = async (sql: string, values?: unknown[]): Promise<{ rows: any[] }> => {
      const result = await query(sql, values);
      return { rows: result.rows ?? [] };
    };

    const buildWhere = (filter: string | undefined): string => {
      if (!filter) return '';
      const where = parseFilterToSql(filter);
      return where ? ` WHERE ${where}` : '';
    };

    return {
      async getFullList(options?: { sort?: string }): Promise<any[]> {
        let sql = `SELECT * FROM ${table}`;
        if (options?.sort) sql += parseSort(options.sort);
        const { rows } = await run(sql);
        return rows;
      },
      async getList(page: number, perPage: number, options?: ListOptions): Promise<{ items: any[]; totalItems: number }> {
        let sql = `SELECT * FROM ${table}`;
        const where = buildWhere(options?.filter);
        if (where) sql += where;
        if (options?.sort) sql += parseSort(options.sort);
        // totalItems = total matching rows (ignoring page/perPage).
        const countSql = `SELECT COUNT(*)::int AS total FROM ${table}${where}`;
        const countResult = await run(countSql);
        const totalItems = countResult.rows[0]?.total ?? 0;
        const offset = (page - 1) * perPage;
        const { rows } = await run(`${sql} LIMIT ${perPage} OFFSET ${offset}`);
        return { items: rows, totalItems };
      },
      async getFirstListItem(filter?: string, options?: GetFirstListItemOptions): Promise<any> {
        if (!filter) throw new Error('getFirstListItem requires a filter');
        const where = buildWhere(filter);
        let sql = `SELECT * FROM ${table}${where}`;
        if (options?.sort) sql += parseSort(options.sort);
        const { rows } = await run(`${sql} LIMIT 1`);
        if (rows.length === 0) throw new NotFoundError();
        return rows[0];
      },
      async create(data: Record<string, unknown>): Promise<any> {
        // PocketBase auto-assigns ids; Neon tables have `id text PRIMARY KEY`
        // with no default, so generate one when the caller omits it.
        const { id: givenId, ...rest } = data;
        const record: Record<string, unknown> =
          givenId === undefined || givenId === null || givenId === ''
            ? { id: randomUUID(), ...rest }
            : data;
        const cols = Object.keys(record);
        if (cols.length === 0) throw new Error('create requires data');
        const colList = cols.join(', ');
        const valList = cols.map((c) => encodeValue(record[c])).join(', ');
        const sql = `INSERT INTO ${table} (${colList}) VALUES (${valList}) RETURNING *`;
        const { rows } = await run(sql);
        return rows[0];
      },
      async update(id: string, data: Record<string, unknown>): Promise<void> {
        const cols = Object.keys(data);
        if (cols.length === 0) return;
        const setList = cols.map((c) => `${c} = ${encodeValue(data[c])}`).join(', ');
        const sql = `UPDATE ${table} SET ${setList} WHERE id = ${sqlLiteral(id)}`;
        await run(sql);
      },
      async getOne(id: string): Promise<any> {
        const sql = `SELECT * FROM ${table} WHERE id = ${sqlLiteral(id)} LIMIT 1`;
        const { rows } = await run(sql);
        if (rows.length === 0) throw new NotFoundError();
        return rows[0];
      },
      async delete(id: string): Promise<boolean> {
        const sql = `DELETE FROM ${table} WHERE id = ${sqlLiteral(id)} RETURNING *`;
        const { rows } = await run(sql);
        return rows.length > 0;
      },
    };
  };
  return { collection };
}

import { neon } from '@neondatabase/serverless';

/** Build the Queryable used by createNeonDbClient from DATABASE_URL / NEON_DATABASE_URL. */
export function createQueryFromEnv(
  env: { DATABASE_URL?: string; NEON_DATABASE_URL?: string } = process.env as unknown as { DATABASE_URL?: string; NEON_DATABASE_URL?: string },
): Queryable {
  const connectionString = env.DATABASE_URL ?? env.NEON_DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL or NEON_DATABASE_URL is not set');
  }
  const sql = neon(connectionString);
  return async (text: string) => {
    const rows = await sql.query(text);
    return { rows };
  };
}

/** Env shape accepted by createPbClient (DATABASE_URL / NEON_DATABASE_URL). */
export type HotEnv = {
  DATABASE_URL?: string;
  NEON_DATABASE_URL?: string;
};

/**
 * PocketBase-compatible client factory over Neon.
 * Replaces the PocketBase `createPbClient` (which authenticated a service
 * account); the Neon client needs no auth.
 */
export async function createPbClient(env: HotEnv = process.env as unknown as HotEnv) {
  const query = createQueryFromEnv(env);
  return createNeonDbClient({ query });
}
