'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';
import { NAV_ITEMS, isNavItemActive } from './SidebarNav';

/**
 * Horizontal 26px pill tabs for the 8 routes, rendered in the 36px top
 * bar. Doubles as the mobile nav below `lg` (sidebar hidden): the strip
 * scrolls horizontally instead of wrapping.
 */
export function PillTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Dashboard pages"
      className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {NAV_ITEMS.map((item) => {
        const active = isNavItemActive(item.href, pathname);
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex h-[var(--pill-tab-height)] shrink-0 items-center rounded-full px-3 text-[13px] whitespace-nowrap transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
              active
                ? 'bg-worktree-sidebar font-medium text-foreground'
                : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
