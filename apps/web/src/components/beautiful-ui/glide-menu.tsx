// Glide hover indicator reimplemented for Zod, inspired by Beautiful UI's GlideMenu (MIT, Shane Levine). Not copied source.
'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

import { cn } from '@/lib/utils';

// Layout effect on the client (before paint, so the pill rests in place
// on first render instead of gliding in from the origin); plain effect
// during SSR.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function keyFromEventTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>('[data-glide-key]')?.dataset.glideKey ?? null;
}

/**
 * Wraps a vertical list of items rendered with `data-glide-key={key}` and
 * draws an absolutely-positioned pill behind them. The pill glides
 * (top/height, ~180ms) to the hovered or keyboard-focused item, rests on
 * the `activeKey` item when neither is engaged, and hides when there is
 * no active item either. Under `prefers-reduced-motion` the transition
 * classes are not applied, so the pill jumps instead of gliding.
 */
export function GlideMenu({
  activeKey,
  className,
  children,
}: {
  activeKey?: string;
  className?: string;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef(new Map<string, HTMLElement>());
  const hoverKeyRef = useRef<string | null>(null);
  const focusKeyRef = useRef<string | null>(null);
  const transientKeyRef = useRef<string | null>(null);
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);

  const collectItems = useCallback(() => {
    const map = new Map<string, HTMLElement>();
    containerRef.current
      ?.querySelectorAll<HTMLElement>('[data-glide-key]')
      .forEach((el) => {
        if (el.dataset.glideKey) map.set(el.dataset.glideKey, el);
      });
    itemsRef.current = map;
  }, []);

  const measureKey = useCallback(
    (key: string | null | undefined) => {
      if (!key) {
        setPill(null);
        return;
      }
      collectItems();
      const el = itemsRef.current.get(key);
      const container = containerRef.current;
      if (!el || !container || el.offsetHeight === 0) {
        setPill(null);
        return;
      }
      // offsetTop is relative to the offsetParent chain; sum it up to the
      // (relative) container so the pill positions correctly regardless
      // of intermediate wrappers.
      let top = el.offsetTop;
      let parent = el.offsetParent as HTMLElement | null;
      while (parent && parent !== container) {
        top += parent.offsetTop;
        parent = parent.offsetParent as HTMLElement | null;
      }
      const height = el.offsetHeight;
      setPill((prev) => (prev && prev.top === top && prev.height === height ? prev : { top, height }));
    },
    [collectItems],
  );

  // Most recently engaged transient (hover/focus) wins; otherwise rest
  // on the active item.
  const syncPill = useCallback(() => {
    measureKey(transientKeyRef.current ?? activeKey ?? null);
  }, [measureKey, activeKey]);

  // Initial mount + activeKey changes (soft navigation): reposition
  // before paint, keeping any hover/focus transient in place.
  useIsomorphicLayoutEffect(() => {
    syncPill();
  }, [syncPill]);

  useEffect(() => {
    const onResize = () => syncPill();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [syncPill]);

  const handleMouseOver = (event: MouseEvent<HTMLDivElement>) => {
    const key = keyFromEventTarget(event.target);
    if (!key) return;
    hoverKeyRef.current = key;
    transientKeyRef.current = key;
    measureKey(key);
  };

  const handleMouseLeave = () => {
    hoverKeyRef.current = null;
    transientKeyRef.current = focusKeyRef.current;
    syncPill();
  };

  // React's onFocus bubbles (focusin), so keyboard tabbing into the list
  // glides the pill just like hover.
  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    const key = keyFromEventTarget(event.target);
    if (!key) return;
    focusKeyRef.current = key;
    transientKeyRef.current = key;
    measureKey(key);
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    focusKeyRef.current = null;
    transientKeyRef.current = hoverKeyRef.current;
    syncPill();
  };

  return (
    <div
      ref={containerRef}
      className={cn('relative', className)}
      onMouseOver={handleMouseOver}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      {pill ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 z-0 rounded-md bg-accent motion-safe:transition-[top,height] motion-safe:duration-[180ms] motion-safe:ease-out"
          style={{ top: pill.top, height: pill.height }}
        />
      ) : null}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
