'use client';

// Polling hook + shell live-status context.
//
// `usePolling` is a React port of the vanilla `poll()` (former shell,
// lines 498-521): run immediately,
// tick on an interval, skip ticks while the document is hidden or a
// fetch is already in flight, refetch on `visibilitychange` return,
// and clean up (interval + listener) on unmount. Around each fetch it
// reports settled success/failure into the live-status context so the
// shell pill/banner/status bar can derive its state (see
// `deriveLiveState`). A fetchFn that resolves is a success; a fetchFn
// that rejects is a failure (and is swallowed here, as vanilla `poll`
// caught and logged, so interval ticks never surface unhandled
// rejections).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type LiveState =
  | 'connecting'
  | 'polling'
  | 'connected'
  | 'reconnecting'
  | 'stale'
  | 'paused';

export type LiveStatusSnapshot = {
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  paused: boolean;
  mode: 'poll' | 'stream';
};

/**
 * Pure live-state derivation (exact rules):
 * `paused` if paused; else `connecting` if neither success nor failure
 * has settled; else `stale` if >90s since the last success (baseline
 * `lastFailureAt` when never succeeded); else `reconnecting` if
 * the most recent settle was a failure after a success; else healthy
 * (`connected` for stream mode, `polling` for poll mode).
 */
export function deriveLiveState(snap: LiveStatusSnapshot, nowMs: number): LiveState {
  if (snap.paused) return 'paused';
  if (snap.lastSuccessAt === null && snap.lastFailureAt === null) return 'connecting';
  if (nowMs - (snap.lastSuccessAt ?? snap.lastFailureAt ?? 0) > 90_000) return 'stale';
  if (snap.lastFailureAt !== null && snap.lastFailureAt > (snap.lastSuccessAt ?? 0)) {
    return 'reconnecting';
  }
  return snap.mode === 'stream' ? 'connected' : 'polling';
}

export type LiveStatusContextValue = {
  reportSuccess: () => void;
  reportFailure: () => void;
  setPaused: (p: boolean) => void;
  reset: () => void;
  // Snapshot fields, exposed so the shell can derive the pill state
  // with `deriveLiveState` and render the last-success time. The four
  // callbacks above are the reporting contract pages rely on.
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  paused: boolean;
};

const LiveStatusContext = createContext<LiveStatusContextValue | null>(null);

export function LiveStatusProvider({ children }: { children: ReactNode }) {
  const [lastSuccessAt, setLastSuccessAt] = useState<number | null>(null);
  const [lastFailureAt, setLastFailureAt] = useState<number | null>(null);
  const [paused, setPausedState] = useState(false);

  const reportSuccess = useCallback(() => {
    setLastSuccessAt(Date.now());
  }, []);

  const reportFailure = useCallback(() => {
    setLastFailureAt(Date.now());
  }, []);

  const setPaused = useCallback((p: boolean) => {
    setPausedState(p);
  }, []);

  // Back to never-settled: the shell calls this on route change so the
  // pill re-derives per page.
  const reset = useCallback(() => {
    setLastSuccessAt(null);
    setLastFailureAt(null);
    setPausedState(false);
  }, []);

  const value = useMemo<LiveStatusContextValue>(
    () => ({
      reportSuccess,
      reportFailure,
      setPaused,
      reset,
      lastSuccessAt,
      lastFailureAt,
      paused,
    }),
    [reportSuccess, reportFailure, setPaused, reset, lastSuccessAt, lastFailureAt, paused],
  );

  return <LiveStatusContext.Provider value={value}>{children}</LiveStatusContext.Provider>;
}

export function useLiveStatus(): LiveStatusContextValue {
  const ctx = useContext(LiveStatusContext);
  if (!ctx) {
    throw new Error('useLiveStatus must be used within a LiveStatusProvider');
  }
  return ctx;
}

/** Manual (non-polling) reporting, e.g. for the Glass page's own loads. */
export function useManualReport(): {
  reportSuccess: () => void;
  reportFailure: () => void;
} {
  const { reportSuccess, reportFailure } = useLiveStatus();
  return useMemo(() => ({ reportSuccess, reportFailure }), [reportSuccess, reportFailure]);
}

/**
 * Poll `fetchFn` immediately and then every `intervalMs`. Ticks are
 * skipped while `document.hidden` or while a fetch is in flight, and
 * returning to visibility refetches right away. The latest `fetchFn`
 * is kept in a ref so callers may pass inline closures without
 * resetting the interval on every render.
 */
export function usePolling(
  fetchFn: () => Promise<void>,
  intervalMs: number,
  opts?: { enabled?: boolean },
): void {
  const { reportSuccess, reportFailure } = useLiveStatus();
  const enabled = opts?.enabled ?? true;

  const fetchRef = useRef(fetchFn);
  useEffect(() => {
    fetchRef.current = fetchFn;
  });
  // In-flight guard as a ref (not effect-local state) so it survives
  // effect re-runs when `enabled`/`intervalMs` change mid-fetch.
  const busyRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    let stopped = false;

    const run = async (): Promise<void> => {
      if (stopped || busyRef.current || document.hidden) return;
      busyRef.current = true;
      try {
        await fetchRef.current();
        if (!stopped) reportSuccess();
      } catch (error) {
        if (!stopped) reportFailure();
        console.error('[zod] refresh failed', error);
      } finally {
        busyRef.current = false;
      }
    };

    const onVisibilityChange = (): void => {
      if (!document.hidden) void run();
    };

    const timer = setInterval(() => {
      void run();
    }, intervalMs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    void run();

    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, intervalMs, reportSuccess, reportFailure]);
}
