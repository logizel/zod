'use client';

import { usePathname } from 'next/navigation';

import { PAGE_META, fmtTime } from '@/lib/format';
import { useLiveStatus } from '@/lib/polling';
import { pageKeyFromPathname } from './SidebarNav';

/**
 * 28px bottom status bar. The mode label derives from the route's
 * `PAGE_META` alone (`Poll 15s` from `pollMs`, else `Manual`); the
 * updated time is the live-status context's last success (`Updated —`
 * before the first success, via `fmtTime(null)`).
 */
export function StatusBar() {
  const pathname = usePathname();
  const { lastSuccessAt } = useLiveStatus();
  const meta = PAGE_META[pageKeyFromPathname(pathname)];
  const modeLabel = meta.pollMs ? `Poll ${meta.pollMs / 1000}s` : 'Manual';
  const updated = fmtTime(lastSuccessAt === null ? null : new Date(lastSuccessAt).toISOString());

  return (
    <footer className="flex h-7 shrink-0 items-center overflow-x-auto border-t border-border px-3 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {`Local runtime • Read-only • 24h event ring • ${modeLabel} • Updated ${updated}`}
    </footer>
  );
}
