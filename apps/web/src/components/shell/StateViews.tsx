import { AlertTriangle, Inbox, Loader2, type LucideIcon } from 'lucide-react';

const PANEL_CLASS =
  'flex min-h-[150px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center';

/** Port of `shell.js` `loadingState` (spinner + label) on the neutral panel. */
export function LoadingState({ label }: { label?: string }) {
  return (
    <div role="status" className={PANEL_CLASS}>
      <Loader2 size={20} aria-hidden="true" className="animate-spin text-muted-foreground" />
      <span className="text-sm text-muted-foreground">{label ?? 'Loading…'}</span>
    </div>
  );
}

/** Port of `shell.js` `emptyState` (icon, title, optional detail). */
export function EmptyState({
  title,
  detail,
  icon: Icon = Inbox,
}: {
  title: string;
  detail?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className={PANEL_CLASS}>
      <span className="flex size-10 items-center justify-center rounded-lg border border-border text-muted-foreground">
        <Icon size={22} aria-hidden="true" />
      </span>
      <strong className="text-sm font-medium text-foreground">{title}</strong>
      {detail ? <span className="max-w-md text-sm text-muted-foreground">{detail}</span> : null}
    </div>
  );
}

/** Port of `shell.js` `errorState` (alert icon, title, optional detail). */
export function ErrorState({ title = 'Could not load', detail }: { title?: string; detail?: string }) {
  return (
    <div role="alert" className={PANEL_CLASS}>
      <span className="flex size-10 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-400">
        <AlertTriangle size={22} aria-hidden="true" />
      </span>
      <strong className="text-sm font-medium text-rose-400">{title}</strong>
      {detail ? <span className="max-w-md text-sm text-muted-foreground">{detail}</span> : null}
    </div>
  );
}
