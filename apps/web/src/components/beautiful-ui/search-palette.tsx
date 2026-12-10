// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Search, X, type LucideIcon } from 'lucide-react';

import { NAV_GROUPS } from '@/components/shell/SidebarNav';
import { PAGE_META } from '@/lib/format';
import { filterPaletteItems } from '@/lib/search-filter';
import { cn } from '@/lib/utils';

/** Id of the shell top-bar trigger; focus returns here when the palette closes. */
export const SEARCH_PALETTE_TRIGGER_ID = 'search-palette-trigger';

type PaletteItem = {
  key: string;
  href: string;
  title: string;
  description: string;
  groupLabel: string;
  icon: LucideIcon;
};

/* ─────────────────────────────────────────────────────────
 * SEARCH PALETTE — ⌘K command palette over the dashboard
 * pages, adapted from upstream `SearchList`: input row with
 * clear action, grouped glide-highlighted rows (here the
 * active row is driven by `aria-activedescendant` so focus
 * stays in the input), and the centred empty state.
 * ───────────────────────────────────────────────────────── */

const PALETTE_ITEMS: PaletteItem[] = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({
    key: item.key,
    href: item.href,
    title: item.label,
    description: PAGE_META[item.key].description,
    groupLabel: group.label,
    icon: item.icon,
  })),
);

export function KbdHint({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-muted px-1 font-mono text-[10px] leading-none text-muted-foreground">
      {children}
    </kbd>
  );
}

export function SearchPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const baseId = useId().replace(/:/g, '');
  const listboxId = `${baseId}-listbox`;
  const optionId = (item: PaletteItem) => `${baseId}-option-${item.key}`;

  const filtered = useMemo(() => filterPaletteItems(PALETTE_ITEMS, query), [query]);
  const trimmedQuery = query.trim();
  const effectiveActiveIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;
  const activeItem = filtered[effectiveActiveIndex];

  const indexByKey = useMemo(
    () => new Map(filtered.map((item, index) => [item.key, index])),
    [filtered],
  );

  // Grouped rows in NAV_GROUPS order (filtered preserves input order).
  const groups = useMemo(() => {
    const grouped: Array<{ label: string; items: PaletteItem[] }> = [];
    for (const item of filtered) {
      const group = grouped.find((entry) => entry.label === item.groupLabel);
      if (group) group.items.push(item);
      else grouped.push({ label: item.groupLabel, items: [item] });
    }
    return grouped;
  }, [filtered]);

  // Fresh query/active row every time the palette opens.
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  // Keep the active row visible while arrowing through the list.
  useEffect(() => {
    if (!open) return;
    optionRefs.current[effectiveActiveIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, effectiveActiveIndex]);

  const navigate = (item: PaletteItem) => {
    onOpenChange(false);
    router.push(item.href);
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setActiveIndex(0);
  };

  const clearQuery = () => {
    setQuery('');
    setActiveIndex(0);
    inputRef.current?.focus();
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (activeItem) navigate(activeItem);
    }
    // Escape is handled by Radix Dialog (close + focus return).
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 motion-reduce:animate-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[min(92vw,35rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg outline-none motion-reduce:animate-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            const trigger = document.getElementById(SEARCH_PALETTE_TRIGGER_ID);
            if (trigger) {
              event.preventDefault();
              trigger.focus();
            }
          }}
        >
          <DialogPrimitive.Title className="sr-only">Search pages</DialogPrimitive.Title>

          {/* input row */}
          <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border px-4">
            <Search size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-activedescendant={activeItem ? optionId(activeItem) : undefined}
              aria-autocomplete="list"
              aria-label="Search pages"
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search pages…"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={clearQuery}
                className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* results / empty state */}
          <div
            id={listboxId}
            role="listbox"
            aria-label="Pages"
            className="min-h-0 flex-1 overflow-y-auto p-1.5"
          >
            {trimmedQuery && filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1 px-4 py-8">
                <span
                  aria-hidden="true"
                  className="mb-1.5 flex size-8 items-center justify-center rounded-md bg-accent text-muted-foreground"
                >
                  <Search size={15} />
                </span>
                <span className="text-center text-[13px] font-medium text-foreground">
                  No results for “{trimmedQuery}”
                </span>
                <span className="text-[12px] text-muted-foreground">
                  Adjust your search to try again
                </span>
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.label} role="group" aria-label={group.label}>
                  <div
                    aria-hidden="true"
                    className="px-2.5 pt-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
                  >
                    {group.label}
                  </div>
                  {group.items.map((item) => {
                    const index = indexByKey.get(item.key) ?? 0;
                    const isActive = index === effectiveActiveIndex;
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        id={optionId(item)}
                        ref={(el) => {
                          optionRefs.current[index] = el;
                        }}
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => navigate(item)}
                        className={cn(
                          'flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[13px]',
                          isActive
                            ? 'bg-accent text-accent-foreground'
                            : 'text-foreground',
                        )}
                      >
                        <Icon
                          size={16}
                          aria-hidden="true"
                          className={cn(
                            'shrink-0',
                            isActive ? 'text-foreground' : 'text-muted-foreground',
                          )}
                        />
                        <span className={cn('shrink-0', isActive && 'font-medium')}>
                          {item.title}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                          {item.description}
                        </span>
                        {isActive ? (
                          <CornerDownLeft
                            size={13}
                            aria-hidden="true"
                            className="shrink-0 text-muted-foreground"
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* kbd hints */}
          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <KbdHint>↑</KbdHint>
              <KbdHint>↓</KbdHint>
              to navigate
            </span>
            <span className="flex items-center gap-1.5">
              <KbdHint>↵</KbdHint>
              to select
            </span>
            <span className="flex items-center gap-1.5">
              <KbdHint>esc</KbdHint>
              to close
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
