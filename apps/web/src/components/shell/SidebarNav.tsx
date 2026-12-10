'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Columns3,
  Cpu,
  Globe,
  LayoutGrid,
  Layers,
  ShieldCheck,
  SquareKanban,
  type LucideIcon,
} from 'lucide-react';

import { GlideMenu } from '@/components/beautiful-ui/glide-menu';
import type { PageKey } from '@/lib/format';
import { cn } from '@/lib/utils';

export type NavItem = {
  key: PageKey;
  href: string;
  label: string;
  icon: LucideIcon;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

// Ported from `NAV` in the former vanilla shell — groups, labels
// and hrefs verbatim; icons are the closest lucide equivalents (16px).
// This is the single home for the nav data: `PillTabs` flattens the same
// groups, and the pathname helpers below feed `PageHeader`/`StatusBar`.
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Main',
    items: [
      { key: 'overview', href: '/', label: 'Overview', icon: LayoutGrid },
      { key: 'flow', href: '/flow', label: 'Pipeline Flow', icon: Columns3 },
      { key: 'glass', href: '/glass', label: 'Live Glass', icon: Activity },
    ],
  },
  {
    label: 'Observability',
    items: [
      { key: 'pools', href: '/pools', label: 'Pool Health', icon: Layers },
      { key: 'sources', href: '/sources', label: 'Sources', icon: Globe },
      { key: 'system', href: '/system', label: 'System', icon: Cpu },
    ],
  },
  {
    label: 'Opportunities',
    items: [
      { key: 'boards', href: '/boards', label: 'Boards', icon: SquareKanban },
      { key: 'audit', href: '/audit', label: 'Audit', icon: ShieldCheck },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** Exact match for `/`; prefix match (`href` + `/`) for every other route. */
export function isNavItemActive(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

/** Page key for a pathname (vanilla default: overview). */
export function pageKeyFromPathname(pathname: string | null): PageKey {
  const match = NAV_ITEMS.find((item) => isNavItemActive(item.href, pathname));
  return match ? match.key : 'overview';
}

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-sidebar lg:flex">
      <nav aria-label="Dashboard sections" className="flex-1 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map((group) => {
          const groupActiveKey = group.items.find((item) => isNavItemActive(item.href, pathname))?.key;
          return (
            <div key={group.label} className="mb-5 last:mb-0">
              <div className="px-2 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                {group.label}
              </div>
              <GlideMenu activeKey={groupActiveKey}>
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isNavItemActive(item.href, pathname);
                    const Icon = item.icon;
                    return (
                      <li key={item.key}>
                        <Link
                          href={item.href}
                          data-glide-key={item.key}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
                            active
                              ? 'font-medium text-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <Icon size={16} aria-hidden="true" className="shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </GlideMenu>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
