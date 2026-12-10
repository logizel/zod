import { describe, expect, it } from 'vitest';

import type { MachineEventDto } from '@/handlers/machine';
import { countNewWhilePaused, mergeEvents } from './glass-merge';

function makeEvent(id: string, created: string, overrides: Partial<MachineEventDto> = {}): MachineEventDto {
  return {
    id,
    created,
    trace_id: '',
    agent: '',
    pipeline: '',
    event_type: 'system',
    tool: 'tool',
    provider: '',
    model: '',
    step: '',
    status: 'ok',
    duration_ms: null,
    url: '',
    input_summary: '',
    output_summary: '',
    detail: '',
    baton_to: '',
    meta: {},
    ...overrides,
  };
}

describe('mergeEvents', () => {
  it('dedupes overlapping ids and keeps the latest (incoming) copy', () => {
    const existing = [
      makeEvent('a', '2026-12-10T10:00:00.000Z', { detail: 'old copy' }),
      makeEvent('b', '2026-12-10T09:00:00.000Z'),
    ];
    const incoming = [
      makeEvent('a', '2026-12-10T10:00:00.000Z', { detail: 'latest copy' }),
      makeEvent('c', '2026-12-10T11:00:00.000Z'),
    ];

    const merged = mergeEvents(existing, incoming, 300);

    expect(merged.map((event) => event.id)).toEqual(['c', 'a', 'b']);
    expect(merged.find((event) => event.id === 'a')?.detail).toBe('latest copy');
  });

  it('orders newest-first even when inputs are shuffled', () => {
    const existing = [
      makeEvent('old', '2026-12-10T08:00:00.000Z'),
      makeEvent('new', '2026-12-10T12:00:00.000Z'),
    ];
    const incoming = [
      makeEvent('mid', '2026-12-10T10:00:00.000Z'),
      makeEvent('newer', '2026-12-10T13:00:00.000Z'),
    ];

    const merged = mergeEvents(existing, incoming, 300);

    expect(merged.map((event) => event.id)).toEqual(['newer', 'new', 'mid', 'old']);
  });

  it('enforces the cap, keeping the newest rows', () => {
    const existing = [makeEvent('a', '2026-12-10T10:00:00.000Z')];
    const incoming = [
      makeEvent('b', '2026-12-10T11:00:00.000Z'),
      makeEvent('c', '2026-12-10T12:00:00.000Z'),
      makeEvent('d', '2026-12-10T13:00:00.000Z'),
    ];

    const merged = mergeEvents(existing, incoming, 2);

    expect(merged.map((event) => event.id)).toEqual(['d', 'c']);
  });

  it('returns the existing order when incoming is empty', () => {
    const existing = [
      makeEvent('c', '2026-12-10T12:00:00.000Z'),
      makeEvent('b', '2026-12-10T11:00:00.000Z'),
      makeEvent('a', '2026-12-10T10:00:00.000Z'),
    ];

    const merged = mergeEvents(existing, [], 300);

    expect(merged.map((event) => event.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('countNewWhilePaused', () => {
  it('counts only incoming ids not already present', () => {
    const currentIds = new Set(['a', 'b']);
    const incoming = [
      makeEvent('b', '2026-12-10T11:00:00.000Z'),
      makeEvent('c', '2026-12-10T12:00:00.000Z'),
      makeEvent('d', '2026-12-10T13:00:00.000Z'),
    ];

    expect(countNewWhilePaused(currentIds, incoming)).toBe(2);
  });

  it('returns zero when every incoming id is already present or incoming is empty', () => {
    const currentIds = new Set(['a', 'b']);

    expect(countNewWhilePaused(currentIds, [makeEvent('a', '2026-12-10T10:00:00.000Z')])).toBe(0);
    expect(countNewWhilePaused(currentIds, [])).toBe(0);
  });
});
