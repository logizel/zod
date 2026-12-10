'use client';

import { usePathname } from 'next/navigation';
import { Server } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { PAGE_META } from '@/lib/format';
import { LivePill } from './LivePill';
import { pageKeyFromPathname } from './SidebarNav';

/**
 * Pane header: `Workspace / {title}` breadcrumb, page title and
 * description (from `PAGE_META`), then the `Local` pill and live pill.
 * Stacks vertically below `sm`.
 */
export function PageHeader() {
  const pathname = usePathname();
  const meta = PAGE_META[pageKeyFromPathname(pathname)];

  return (
    <header className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-5">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb">
          <ol className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <li>Workspace</li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-medium text-foreground">
              {meta.title}
            </li>
          </ol>
        </nav>
        <h1 className="mt-1 text-base font-semibold text-foreground">{meta.title}</h1>
        <p className="mt-0.5 max-w-xl text-sm text-muted-foreground">{meta.description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Badge variant="outline" className="h-6 gap-1.5 rounded-full px-2.5 font-medium">
          <Server size={14} aria-hidden="true" />
          Local
        </Badge>
        <LivePill />
      </div>
    </header>
  );
}
