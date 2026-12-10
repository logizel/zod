import { describe, expect, it } from 'vitest';
import { deriveLiveState } from './polling';

const NOW = 1_700_000_000_000;
const SEC = 1_000;

describe('deriveLiveState', () => {
  it('never settled -> connecting (poll and stream)', () => {
    const snap = { lastSuccessAt: null, lastFailureAt: null, paused: false };
    expect(deriveLiveState({ ...snap, mode: 'poll' }, NOW)).toBe('connecting');
    expect(deriveLiveState({ ...snap, mode: 'stream' }, NOW)).toBe('connecting');
  });

  it('success 5s ago -> polling for poll mode, connected for stream mode', () => {
    const snap = {
      lastSuccessAt: NOW - 5 * SEC,
      lastFailureAt: null,
      paused: false,
    };
    expect(deriveLiveState({ ...snap, mode: 'poll' }, NOW)).toBe('polling');
    expect(deriveLiveState({ ...snap, mode: 'stream' }, NOW)).toBe('connected');
  });

  it('paused overrides everything', () => {
    expect(
      deriveLiveState(
        { lastSuccessAt: NOW - 5 * SEC, lastFailureAt: null, paused: true, mode: 'poll' },
        NOW,
      ),
    ).toBe('paused');
    expect(
      deriveLiveState(
        { lastSuccessAt: null, lastFailureAt: null, paused: true, mode: 'stream' },
        NOW,
      ),
    ).toBe('paused');
    // Even stale + failed-most-recently: paused still wins.
    expect(
      deriveLiveState(
        {
          lastSuccessAt: NOW - 200 * SEC,
          lastFailureAt: NOW - 5 * SEC,
          paused: true,
          mode: 'poll',
        },
        NOW,
      ),
    ).toBe('paused');
  });

  it('failure after a recent success -> reconnecting', () => {
    // Success 20s ago, then a failure 10s ago (failure is most recent).
    expect(
      deriveLiveState(
        {
          lastSuccessAt: NOW - 20 * SEC,
          lastFailureAt: NOW - 10 * SEC,
          paused: false,
          mode: 'poll',
        },
        NOW,
      ),
    ).toBe('reconnecting');
  });

  it('success 91s ago -> stale', () => {
    expect(
      deriveLiveState(
        { lastSuccessAt: NOW - 91 * SEC, lastFailureAt: null, paused: false, mode: 'poll' },
        NOW,
      ),
    ).toBe('stale');
  });

  it('failure-only 91s ago (never succeeded) -> stale', () => {
    expect(
      deriveLiveState(
        { lastSuccessAt: null, lastFailureAt: NOW - 91 * SEC, paused: false, mode: 'poll' },
        NOW,
      ),
    ).toBe('stale');
  });

  it('failure-only 5s ago (never succeeded) -> reconnecting', () => {
    expect(
      deriveLiveState(
        { lastSuccessAt: null, lastFailureAt: NOW - 5 * SEC, paused: false, mode: 'poll' },
        NOW,
      ),
    ).toBe('reconnecting');
  });

  it('success 89s ago -> healthy', () => {
    const snap = {
      lastSuccessAt: NOW - 89 * SEC,
      lastFailureAt: null,
      paused: false,
    };
    expect(deriveLiveState({ ...snap, mode: 'poll' }, NOW)).toBe('polling');
    expect(deriveLiveState({ ...snap, mode: 'stream' }, NOW)).toBe('connected');
  });

  it('success exactly 90s ago -> healthy (stale threshold is strict >90s)', () => {
    expect(
      deriveLiveState(
        { lastSuccessAt: NOW - 90 * SEC, lastFailureAt: null, paused: false, mode: 'poll' },
        NOW,
      ),
    ).toBe('polling');
  });

  it('stale takes precedence over reconnecting once success is >90s old', () => {
    expect(
      deriveLiveState(
        {
          lastSuccessAt: NOW - 91 * SEC,
          lastFailureAt: NOW - 50 * SEC,
          paused: false,
          mode: 'stream',
        },
        NOW,
      ),
    ).toBe('stale');
  });
});
