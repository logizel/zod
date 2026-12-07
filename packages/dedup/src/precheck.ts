// Two-tier pre-scrape check (D-12, MEM-01/MEM-03): hot PB fingerprint
// equality first, then exactly one keyed tombstone lookup by url_hash.
//
// Verdicts: hot-hit (seen live), tombstoned (decided before, skip without
// re-audit), fresh (unseen — proceed to scrape). Both lookups are single-row
// point reads; this module carries no write and no row-removal path.

import {
  fingerprint,
  hashUrl,
  normalizeUrl,
  type FingerprintInput,
} from './fingerprint.js';

export type PrecheckVerdict = 'fresh' | 'hot-hit' | 'tombstoned';

/** Hot-store port: single-row fingerprint-equality read (localhost PB). */
export interface HotStore {
  hasFingerprint(fingerprint: string): Promise<boolean>;
}

/** Tombstone port: single-row hash-key read (PocketBase tombstone_ledger). */
export interface TombstoneRef {
  url_hash: string;
  fingerprint: string;
}

export interface TombstoneStore {
  findTombstone(urlHash: string): Promise<TombstoneRef | null>;
}

/**
 * Consult hot storage first, then the tombstone ledger by single-row key
 * lookup. A hot hit returns before the tombstone store is ever touched.
 */
export async function precheck(
  input: FingerprintInput,
  hot: HotStore,
  tombstones: TombstoneStore,
): Promise<PrecheckVerdict> {
  const digest = fingerprint(input);
  if (await hot.hasFingerprint(digest)) {
    return 'hot-hit';
  }
  const urlHash = hashUrl(normalizeUrl(input.url));
  const tombstone = await tombstones.findTombstone(urlHash);
  return tombstone === null ? 'fresh' : 'tombstoned';
}
