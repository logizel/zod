'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';

import { LiveStatusProvider, useLiveStatus } from '@/lib/polling';
import { useDerivedLiveState } from './LivePill';
import { PageHeader } from './PageHeader';
import { PillTabs } from './PillTabs';
import { SidebarNav } from './SidebarNav';
import { StatusBar } from './StatusBar';

/**
 * Orca frame inside the live-status provider: 36px top bar (brand +
 * pill tabs), desktop sidebar, and the 6px-inset main pane card holding
 * the page header, staleness banner, scrollable `{children}` and the
 * 28px status bar. Route changes reset the live-status snapshot so the
 * pill re-derives per page.
 */
function ShellFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { reset } = useLiveStatus();
  const liveState = useDerivedLiveState();

  useEffect(() => {
    reset();
  }, [pathname, reset]);

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex h-[var(--app-header-height)] shrink-0 items-center gap-3 border-b border-border bg-sidebar px-3">
        <Link
          href="/"
          aria-label="Zod home"
          className="flex shrink-0 items-center gap-2 rounded-md focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span
            aria-hidden="true"
            className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground"
          >
            <Sparkles size={14} />
          </span>
          <span className="text-sm font-semibold text-foreground">Zod</span>
        </Link>
        <PillTabs />
      </header>

      <div className="flex min-h-0 flex-1">
        <SidebarNav />
        <div className="flex min-w-0 flex-1 flex-col p-[var(--pane-inset)]">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-border bg-card">
            <PageHeader />
            {liveState === 'stale' ? (
              <div
                role="status"
                className="border-b border-border bg-rose-500/10 px-4 py-2 text-sm text-rose-400 sm:px-5"
              >
                Stream stale — last update over 90s ago
              </div>
            ) : null}
            <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
            <StatusBar />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <LiveStatusProvider>
      <ShellFrame>{children}</ShellFrame>
    </LiveStatusProvider>
  );
}
