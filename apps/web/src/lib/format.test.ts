import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PAGE_META,
  STAGE_META,
  elapsed,
  fmtCurrency,
  fmtDate,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  fmtTime,
  hostOf,
  pillClass,
  pipelineClass,
  statusLabel,
  timeAgo,
} from './format';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('fmtNumber / fmtCurrency', () => {
  it('formats numbers with en-IN grouping', () => {
    expect(fmtNumber(1234567)).toBe('12,34,567');
  });

  it('formats currency as ₹ + en-IN integer', () => {
    expect(fmtCurrency(100000)).toBe('₹1,00,000');
  });

  it('returns an em dash for missing values', () => {
    expect(fmtNumber(null)).toBe('—');
    expect(fmtNumber(undefined)).toBe('—');
    expect(fmtNumber('')).toBe('—');
    expect(fmtCurrency(null)).toBe('—');
    expect(fmtCurrency(undefined)).toBe('—');
  });

  it('returns an em dash for non-finite values', () => {
    expect(fmtNumber(Number.NaN)).toBe('—');
    expect(fmtCurrency('not-a-number')).toBe('—');
  });
});

describe('IST date/time formatting', () => {
  const iso = '2026-12-10T00:00:00.000Z';

  it('formats time in Asia/Kolkata', () => {
    expect(fmtTime(iso)).toBe('05:30:00');
  });

  it('formats date-time in Asia/Kolkata', () => {
    expect(fmtDateTime(iso)).toContain('05:30');
  });

  it('formats a date for a valid ISO input', () => {
    expect(fmtDate(iso)).toContain('2026');
  });

  it('returns an em dash for invalid date inputs', () => {
    expect(fmtDate('not-a-date')).toBe('—');
    expect(fmtDateTime('not-a-date')).toBe('—');
    expect(fmtTime('not-a-date')).toBe('—');
    expect(fmtDate(null)).toBe('—');
    expect(fmtTime(undefined)).toBe('—');
    expect(timeAgo('not-a-date')).toBe('—');
    expect(elapsed(null)).toBe('—');
  });
});

describe('fmtDuration', () => {
  it('formats sub-second values as ms', () => {
    expect(fmtDuration(900)).toBe('900 ms');
  });

  it('formats seconds with one decimal under 10s', () => {
    expect(fmtDuration(1500)).toBe('1.5 s');
  });

  it('formats minutes and seconds', () => {
    expect(fmtDuration(65000)).toBe('1m 5s');
  });

  it('returns an em dash for missing/non-finite values', () => {
    expect(fmtDuration(null)).toBe('—');
    expect(fmtDuration(undefined)).toBe('—');
    expect(fmtDuration(Number.NaN)).toBe('—');
  });
});

describe('timeAgo / elapsed', () => {
  const now = Date.parse('2026-12-10T12:00:00.000Z');

  it('renders minutes-ago via humanSpan', () => {
    vi.spyOn(Date, 'now').mockReturnValue(now);
    expect(timeAgo('2026-12-10T11:55:00.000Z')).toBe('5m ago');
  });

  it('renders elapsed as m:ss', () => {
    vi.spyOn(Date, 'now').mockReturnValue(now);
    expect(elapsed('2026-12-10T11:57:55.000Z')).toBe('2:05');
  });
});

describe('pillClass / statusLabel', () => {
  it('maps known aliases', () => {
    expect(pillClass('60s-cooldown')).toBe('cooldown');
    expect(pillClass('daily-cap')).toBe('error');
    expect(pillClass('done')).toBe('ok');
    expect(pillClass('ready')).toBe('ok');
  });

  it('falls back to neutral for unknown/missing statuses', () => {
    expect(pillClass(undefined)).toBe('neutral');
    expect(pillClass(null)).toBe('neutral');
    expect(pillClass('whatever')).toBe('neutral');
  });

  it('labels statuses, preserving unknown input', () => {
    expect(statusLabel('daily-cap')).toBe('daily cap');
    expect(statusLabel('60s-cooldown')).toBe('cooldown');
    expect(statusLabel(undefined)).toBe('—');
    expect(statusLabel('Custom')).toBe('Custom');
  });
});

describe('pipelineClass', () => {
  it('returns the bare kind for known pipelines', () => {
    expect(pipelineClass('loot')).toBe('loot');
    expect(pipelineClass('events')).toBe('events');
    expect(pipelineClass('SOCIAL')).toBe('social');
  });

  it('falls back to other for unknown/missing pipelines', () => {
    expect(pipelineClass('nope')).toBe('other');
    expect(pipelineClass(undefined)).toBe('other');
    expect(pipelineClass(null)).toBe('other');
  });
});

describe('hostOf', () => {
  it('strips www. from the hostname', () => {
    expect(hostOf('https://www.example.com/x')).toBe('example.com');
  });

  it('returns an empty string for invalid urls', () => {
    expect(hostOf('not a url')).toBe('');
    expect(hostOf(undefined)).toBe('');
    expect(hostOf(null)).toBe('');
  });
});

describe('STAGE_META / PAGE_META', () => {
  it('carries the vanilla stage labels and hints', () => {
    expect(STAGE_META).toEqual({
      queued: { label: 'Queued', hint: 'Waiting for a worker' },
      fetching: { label: 'Fetching', hint: 'Fetch + sanitize' },
      auditing: { label: 'Auditing', hint: 'LLM audit' },
      routing: { label: 'Routing', hint: 'Gate + channel' },
      delivered: { label: 'Delivered', hint: 'Posted to Discord' },
    });
  });

  it('carries per-route poll intervals, with glass manual', () => {
    expect(PAGE_META.overview.pollMs).toBe(15000);
    expect(PAGE_META.flow.pollMs).toBe(10000);
    expect(PAGE_META.pools.pollMs).toBe(10000);
    expect(PAGE_META.boards.pollMs).toBe(30000);
    expect(PAGE_META.audit.pollMs).toBe(15000);
    expect(PAGE_META.sources.pollMs).toBe(30000);
    expect(PAGE_META.system.pollMs).toBe(5000);
    expect(PAGE_META.glass.pollMs).toBeUndefined();
  });

  it('carries the vanilla titles, descriptions, and modes', () => {
    expect(PAGE_META.overview.title).toBe('Overview');
    expect(PAGE_META.overview.mode).toBe('stream');
    expect(PAGE_META.glass.title).toBe('Machine Glass');
    expect(PAGE_META.glass.mode).toBe('stream');
    expect(PAGE_META.flow.mode).toBe('poll');
    expect(PAGE_META.system.description).toBe(
      'Runtime, retention, SSE viewers, and the scheduler heartbeat.',
    );
  });
});
