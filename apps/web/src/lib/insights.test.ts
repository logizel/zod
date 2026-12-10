import { describe, expect, it } from 'vitest';

import type { MachineEventDto } from '@/handlers/machine';
import { deriveInsights } from './insights';

const HOUR_MS = 3_600_000;

// Fixed "now": 2026-12-10T05:30:00Z === 11:00 IST (UTC+05:30), exactly on an
// IST hour boundary. In the shifted frame istNow = 11:00, so the current
// bucket start is 11:00 shifted and bucket 0 starts 23h earlier.
const NOW_MS = Date.parse('2026-12-10T05:30:00.000Z');
const NOW_ISO = '2026-12-10T05:30:00.000Z';

function isoAt(ms: number): string {
  return new Date(ms).toISOString();
}

function makeEvent(created: string, overrides: Partial<MachineEventDto> = {}): MachineEventDto {
  return {
    id: 'evt-1',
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

describe('deriveInsights', () => {
  it('returns exactly 3 entries in activity/baton/errors order with exact titles', () => {
    const insights = deriveInsights([], NOW_MS);

    expect(insights).toHaveLength(3);
    expect(insights.map((insight) => insight.key)).toEqual(['activity', 'baton', 'errors']);
    expect(insights.map((insight) => insight.title)).toEqual([
      'Machine activity',
      'Baton passes',
      'Errors',
    ]);
  });

  it('returns all-zero buckets and value 0 for empty events', () => {
    const insights = deriveInsights([], NOW_MS);

    for (const insight of insights) {
      expect(insight.value).toBe(0);
      expect(insight.buckets).toHaveLength(24);
      expect(insight.buckets).toEqual(new Array(24).fill(0));
      expect(typeof insight.sub).toBe('string');
      expect(insight.sub.length).toBeGreaterThan(0);
    }
  });

  it('puts a single event at nowMs in activity bucket 23 with value 1', () => {
    const insights = deriveInsights([makeEvent(NOW_ISO)], NOW_MS);

    expect(insights[0].value).toBe(1);
    expect(insights[0].buckets).toHaveLength(24);
    expect(insights[0].buckets[23]).toBe(1);
    expect(insights[0].buckets.reduce((sum, n) => sum + n, 0)).toBe(1);
    // Not a baton pass and not an error.
    expect(insights[1].value).toBe(0);
    expect(insights[2].value).toBe(0);
  });

  it('lands a 00:00Z event in the IST-aligned bucket for the pinned scenario', () => {
    // nowMs = 2026-12-10T05:30:00Z (IST 11:00, shifted current bucket start 11:00).
    // Event 2026-12-10T00:00:00Z is 05:30 IST, so its shifted hour floor is 05:00.
    // Index = 23 + (05:00 - 11:00) / 1h = 17.
    // (UTC-aligned math would wrongly give 18: current UTC hour 05:00, event hour 00:00.)
    const insights = deriveInsights([makeEvent('2026-12-10T00:00:00.000Z')], NOW_MS);

    expect(insights[0].buckets[17]).toBe(1);
    expect(insights[0].value).toBe(1);
    expect(insights[0].buckets.reduce((sum, n) => sum + n, 0)).toBe(1);
  });

  it('aligns IST hour boundaries at :30 UTC, independent of runner timezone', () => {
    // 05:29Z = 10:59 IST -> shifted hour 10:00 -> index 23 + (10 - 11) = 22.
    // 05:30Z = 11:00 IST -> shifted hour 11:00 -> index 23 (also exactly nowMs).
    const before = deriveInsights([makeEvent('2026-12-10T05:29:00.000Z')], NOW_MS);
    expect(before[0].buckets[22]).toBe(1);
    expect(before[0].value).toBe(1);

    const atBoundary = deriveInsights([makeEvent('2026-12-10T05:30:00.000Z')], NOW_MS);
    expect(atBoundary[0].buckets[23]).toBe(1);
    expect(atBoundary[0].value).toBe(1);
  });

  it('filters baton and error series while activity counts every event', () => {
    const insights = deriveInsights(
      [
        makeEvent(NOW_ISO, { id: 'plain' }),
        makeEvent(NOW_ISO, { id: 'baton', baton_to: 'agent-x' }),
        makeEvent(NOW_ISO, { id: 'error', status: 'error' }),
        makeEvent(NOW_ISO, { id: 'both', baton_to: 'agent-y', status: 'error' }),
        makeEvent(NOW_ISO, { id: 'empty-baton-error', baton_to: '', status: 'error' }),
      ],
      NOW_MS,
    );

    // activity: all 5 in the current bucket.
    expect(insights[0].value).toBe(5);
    expect(insights[0].buckets[23]).toBe(5);
    // baton: 'baton' + 'both' only (empty baton_to is falsy).
    expect(insights[1].value).toBe(2);
    expect(insights[1].buckets[23]).toBe(2);
    // errors: 'error' + 'both' + 'empty-baton-error' only.
    expect(insights[2].value).toBe(3);
    expect(insights[2].buckets[23]).toBe(3);
  });

  it('ignores an event 25h old', () => {
    const insights = deriveInsights([makeEvent(isoAt(NOW_MS - 25 * HOUR_MS))], NOW_MS);

    for (const insight of insights) {
      expect(insight.value).toBe(0);
      expect(insight.buckets).toEqual(new Array(24).fill(0));
    }
  });

  it('ignores future events', () => {
    const insights = deriveInsights(
      [
        makeEvent(isoAt(NOW_MS + 1)),
        makeEvent(isoAt(NOW_MS + HOUR_MS)),
      ],
      NOW_MS,
    );

    for (const insight of insights) {
      expect(insight.value).toBe(0);
      expect(insight.buckets).toEqual(new Array(24).fill(0));
    }
  });

  it('includes an event exactly at the window start in bucket 0', () => {
    // Window start (shifted) = current bucket start (11:00) - 23h = 12:00 the
    // previous day shifted, i.e. NOW_MS - 23h in real time (now is on the hour).
    const windowStartMs = NOW_MS - 23 * HOUR_MS;
    const insights = deriveInsights([makeEvent(isoAt(windowStartMs))], NOW_MS);

    expect(insights[0].buckets[0]).toBe(1);
    expect(insights[0].value).toBe(1);
  });

  it('excludes an event 1ms before the window start', () => {
    const windowStartMs = NOW_MS - 23 * HOUR_MS;
    const insights = deriveInsights([makeEvent(isoAt(windowStartMs - 1))], NOW_MS);

    expect(insights[0].value).toBe(0);
    expect(insights[0].buckets).toEqual(new Array(24).fill(0));
  });

  it('excludes an event exactly at the current-bucket end', () => {
    // Current bucket ends at shifted start + 1h; now is exactly on the IST hour,
    // so that instant is NOW_MS + 1h in real time.
    const insights = deriveInsights([makeEvent(isoAt(NOW_MS + HOUR_MS))], NOW_MS);

    expect(insights[0].value).toBe(0);
    expect(insights[0].buckets).toEqual(new Array(24).fill(0));
  });

  it('ignores invalid created strings without throwing', () => {
    expect(() =>
      deriveInsights(
        [makeEvent('not-a-date'), makeEvent(''), makeEvent('2026-13-40T99:99:99Z')],
        NOW_MS,
      ),
    ).not.toThrow();

    const insights = deriveInsights(
      [makeEvent('not-a-date'), makeEvent(''), makeEvent(NOW_ISO)],
      NOW_MS,
    );
    expect(insights[0].value).toBe(1);
    expect(insights[0].buckets[23]).toBe(1);
  });
});
