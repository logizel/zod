'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

import { PAGE_META } from '@/lib/format';
import { deriveLiveState, useLiveStatus, type LiveState } from '@/lib/polling';
import { cn } from '@/lib/utils';
import { pageKeyFromPathname } from './SidebarNav';

const LIVE_LABELS: Record<LiveState, string> = {
  connecting: 'Connecting…',
  polling: 'Auto-refresh',
  connected: 'Live',
  reconnecting: 'Reconnecting…',
  stale: 'Stream stale',
  paused: 'Paused',
};

// Green healthy, amber connecting/reconnecting, rose stale, muted paused.
const LIVE_DOT_CLASSES: Record<LiveState, string> = {
  connecting: 'bg-amber-500',
  polling: 'bg-emerald-500',
  connected: 'bg-emerald-500',
  reconnecting: 'bg-amber-500',
  stale: 'bg-rose-500',
  paused: 'bg-muted-foreground',
};

/**
 * Derived live state for the current route. Re-derives on a 5s local
 * tick so the 90s stale transition fires without a fetch. Shared by
 * `LivePill` and the `AppShell` staleness banner so both always agree.
 */
export function useDerivedLiveState(): LiveState {
  const { lastSuccessAt, lastFailureAt, paused } = useLiveStatus();
  const pathname = usePathname();
  const mode = PAGE_META[pageKeyFromPathname(pathname)].mode;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return deriveLiveState({ lastSuccessAt, lastFailureAt, paused, mode }, nowMs);
}

export function LivePill() {
  const state = useDerivedLiveState();

  return (
    <span
      data-live-state={state}
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 text-xs font-medium text-foreground"
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', LIVE_DOT_CLASSES[state])} />
      <span>{LIVE_LABELS[state]}</span>
    </span>
  );
}
