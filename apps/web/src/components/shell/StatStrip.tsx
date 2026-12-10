import type { LucideIcon } from 'lucide-react';

export type StatStripItem = {
  icon: LucideIcon;
  value: string;
  label: string;
  sub?: string;
  note?: string;
};

/**
 * Flat bordered stat cells (port of the vanilla `.stat-card` row, pastel
 * tints dropped): bordered icon square, optional uppercase note, large
 * tabular value, label, and optional sub-line.
 */
export function StatStrip({ items }: { items: StatStripItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))]">
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <div
            key={`${item.label}-${index}`}
            className="rounded-lg border border-border bg-card p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border text-foreground">
                <Icon size={16} aria-hidden="true" />
              </span>
              {item.note ? (
                <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {item.note}
                </span>
              ) : null}
            </div>
            <div className="mt-3 text-[26px] leading-none font-semibold tracking-tight text-foreground tabular-nums">
              {item.value}
            </div>
            <div className="mt-1.5 text-sm font-medium text-foreground">{item.label}</div>
            {item.sub ? <div className="mt-0.5 text-xs text-muted-foreground">{item.sub}</div> : null}
          </div>
        );
      })}
    </div>
  );
}
