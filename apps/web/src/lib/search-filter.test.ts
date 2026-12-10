import { describe, expect, it } from 'vitest';

import { filterPaletteItems } from './search-filter';

const ITEMS = [
  { title: 'Overview', description: 'A quiet, live view of the swarm', href: '/' },
  { title: 'Pipeline Flow', description: 'Every candidate between discovery and Discord', href: '/flow' },
  { title: 'Pool Health', description: 'Free-tier model buckets and cooldowns', href: '/pools' },
  { title: 'Boards', href: '/boards' },
] as const;

describe('filterPaletteItems', () => {
  it('returns all items in order for an empty query', () => {
    expect(filterPaletteItems(ITEMS, '')).toEqual([...ITEMS]);
  });

  it('matches titles case-insensitively', () => {
    expect(filterPaletteItems(ITEMS, 'pool')).toEqual([ITEMS[2]]);
    expect(filterPaletteItems(ITEMS, 'POOL')).toEqual([ITEMS[2]]);
    expect(filterPaletteItems(ITEMS, 'PiPeLiNe')).toEqual([ITEMS[1]]);
  });

  it('matches descriptions case-insensitively when the title does not match', () => {
    expect(filterPaletteItems(ITEMS, 'cooldowns')).toEqual([ITEMS[2]]);
    expect(filterPaletteItems(ITEMS, 'DISCORD')).toEqual([ITEMS[1]]);
  });

  it('returns an empty array when nothing matches', () => {
    expect(filterPaletteItems(ITEMS, 'zzzz-not-present')).toEqual([]);
  });

  it('returns all items for a whitespace-only query', () => {
    expect(filterPaletteItems(ITEMS, '   \t  ')).toEqual([...ITEMS]);
  });

  it('trims surrounding whitespace from the query', () => {
    expect(filterPaletteItems(ITEMS, '  pool  ')).toEqual([ITEMS[2]]);
  });

  it('preserves original order across multiple matches', () => {
    // 'o' occurs in Overview, Pipeline Flow (title+description), Pool Health
    // (title+description) and Boards (title) — all four, in input order.
    expect(filterPaletteItems(ITEMS, 'o')).toEqual([...ITEMS]);

    const ordered = [
      { title: 'Alpha swarm', description: 'first' },
      { title: 'Beta', description: 'swarm second' },
      { title: 'Gamma swarm', description: 'third' },
      { title: 'Delta', description: 'unrelated' },
    ];
    expect(filterPaletteItems(ordered, 'swarm')).toEqual([ordered[0], ordered[1], ordered[2]]);
  });

  it('handles items without a description', () => {
    expect(filterPaletteItems(ITEMS, 'boards')).toEqual([ITEMS[3]]);
    expect(filterPaletteItems(ITEMS, 'cooldowns')).not.toContain(ITEMS[3]);
  });
});
