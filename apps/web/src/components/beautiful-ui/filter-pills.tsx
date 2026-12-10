// Ported from Beautiful UI (https://www.beautifului.dev/) — MIT License, Copyright (c) 2026 Shane Levine. Adapted for Zod (tokens/icons/deps).
'use client';

import { useRef, type KeyboardEvent } from 'react';

/* ─────────────────────────────────────────────────────────
 * FILTER PILLS — chip radiogroup adapted from the filter
 * chips in upstream `FilterTable`: a horizontally scrolling
 * row of rounded-full pills (`h-6.5 px-2.5 text-[12px]`),
 * the active one raised on a contrasting surface with a
 * shadow, the rest plain muted text with a hover fill.
 *
 * Upstream chips also carry a status dot and a count badge;
 * both are dropped here (the Zod options carry only a value
 * and a label). Token rewrites: the upstream raised-surface
 * active treatment → `bg-primary text-primary-foreground
 * shadow-sm`; the muted-text + hover-fill treatment →
 * `text-muted-foreground hover:bg-accent
 * hover:text-foreground`; focus uses the host `ring` token.
 * Radiogroup keyboard
 * semantics are host code: roving tabindex (checked option
 * is the single tab stop), ←/→ move and select (wrapping),
 * Home/End jump to first/last, Space/Enter select the
 * focused option.
 * ───────────────────────────────────────────────────────── */

export function FilterPills({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const checkedIndex = options.findIndex((option) => option.value === value);
  // Roving tabindex anchor: the checked option, or the first option when
  // the controlled value matches none of the options.
  const tabbableIndex = checkedIndex >= 0 ? checkedIndex : 0;

  function selectIndex(index: number): void {
    const option = options[index];
    if (!option) return;
    buttonRefs.current[index]?.focus();
    if (option.value !== value) onChange(option.value);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    if (!options.length) return;
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        selectIndex((index + 1) % options.length);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        selectIndex((index - 1 + options.length) % options.length);
        break;
      case 'Home':
        event.preventDefault();
        selectIndex(0);
        break;
      case 'End':
        event.preventDefault();
        selectIndex(options.length - 1);
        break;
      case ' ':
      case 'Spacebar':
      case 'Enter':
        event.preventDefault();
        selectIndex(index);
        break;
      default:
        break;
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 py-1"
      style={{ scrollbarWidth: 'none' }}
    >
      {options.map((option, index) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={index === tabbableIndex ? 0 : -1}
            onClick={() => selectIndex(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`flex h-6.5 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-[background-color,box-shadow,color] duration-200 motion-reduce:transition-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none ${
              checked
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
