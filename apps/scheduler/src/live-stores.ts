// Production adapters for the two-tier dedup ports.
//
// The dedup package intentionally owns only structural ports. This module is
// the composition layer that binds them to PocketBase, so runStubTick can do
// a real precheck before any fetch.
//
// Both tiers now live in the same PocketBase instance: the hot fingerprint
// check covers live opportunities, and the tombstone ledger is the durable
// decided-URL store. There is no separate cold database to degrade to.

import { createTombstoneIfAbsent, type TombstonePbLike } from '@zod/neon-db/tombstone';

type HotCollection = {
  getFirstListItem(filter: string, options?: unknown): Promise<unknown>;
  create(data: Record<string, unknown>): Promise<unknown>;
};

export type HotPb = {
  collection(name: string): HotCollection;
};

/** Tombstone row shape shared by the ledger and the dedup ports. */
export type TombstoneRow = {
  url_hash: string;
  fingerprint: string;
  terminal_status: string;
  source: string;
  decided_at: string;
};

function isNotFound(err: unknown): boolean {
  const e = err as { status?: number; response?: { code?: number; status?: number } } | null;
  const status = e?.status ?? e?.response?.code ?? e?.response?.status;
  return status === 404;
}

function escapeFilter(value: string): string {
  return value.replace(/'/g, "''");
}

/**
 * Hot-store port backed by PocketBase.
 *
 * Checks both the live opportunities table and the tombstone ledger by
 * fingerprint. The tombstone check keeps rejected candidates from being
 * re-audited even when their candidate URL (the hash key) has changed shape.
 */
export function createHotStore(pb: HotPb): {
  hasFingerprint(fingerprint: string): Promise<boolean>;
} {
  return {
    async hasFingerprint(fingerprint: string): Promise<boolean> {
      const escaped = escapeFilter(fingerprint);
      const checks: Array<{ collection: string; field: string }> = [
        { collection: 'opportunities', field: 'fingerprint_hash' },
        { collection: 'tombstone_ledger', field: 'fingerprint' },
      ];

      for (const check of checks) {
        try {
          await pb.collection(check.collection).getFirstListItem(
            `${check.field} = '${escaped}'`,
          );
          return true;
        } catch (err) {
          if (!isNotFound(err)) throw err;
        }
      }
      return false;
    },
  };
}

async function findTombstoneRow(
  pb: HotPb,
  urlHash: string,
): Promise<TombstoneRow | null> {
  try {
    const row = (await pb
      .collection('tombstone_ledger')
      .getFirstListItem(`url_hash = '${escapeFilter(urlHash)}'`)) as Record<string, unknown>;
    return {
      url_hash: String(row['url_hash']),
      fingerprint: String(row['fingerprint']),
      terminal_status: String(row['terminal_status']),
      source: String(row['source'] ?? ''),
      decided_at: String(row['decided_at']),
    };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

/**
 * Tombstone-store port backed by PocketBase.
 *
 * `findTombstone` is the precheck read; `create` is the idempotent write used
 * by the intake merger and listing-screen rejection paths.
 */
export function createTombstoneStore(pb: HotPb): {
  findTombstone(urlHash: string): Promise<TombstoneRow | null>;
  create(row: TombstoneRow): Promise<void>;
} {
  return {
    findTombstone: (urlHash) => findTombstoneRow(pb, urlHash),
    async create(row: TombstoneRow): Promise<void> {
      await createTombstoneIfAbsent(pb as unknown as TombstonePbLike, row);
    },
  };
}
