import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";
import type { PillVariant } from "@/lib/format";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-1 focus:ring-ring",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow hover:bg-primary/80",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow hover:bg-destructive/80",
        outline: "text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

/**
 * Tint classes keyed by the Task 2 `PillVariant` vocabulary.
 * Spread onto a Badge (via the `status` prop or `className`) so status
 * pills stay legible on the Orca dark surfaces without hex literals.
 */
const badgeStatusVariants: Record<PillVariant, string> = {
  ok: "border-transparent bg-emerald-500/10 text-emerald-400",
  active: "border-transparent bg-emerald-500/10 text-emerald-400",
  start: "border-transparent bg-sky-500/10 text-sky-400",
  error: "border-transparent bg-red-500/10 text-red-400",
  cooldown: "border-transparent bg-amber-500/10 text-amber-400",
  skip: "border-transparent bg-muted text-muted-foreground",
  neutral: "border-transparent bg-muted text-muted-foreground",
};

/** Returns the tint class string for a status pill (see `badgeStatusVariants`). */
function badgeStatusVariant(pill: PillVariant): string {
  return badgeStatusVariants[pill];
}

function Badge({
  className,
  variant,
  status,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    /** When set, applies the `badgeStatusVariant(status)` tint classes. */
    status?: PillVariant;
  }) {
  return (
    <span
      data-slot="badge"
      className={cn(
        badgeVariants({ variant }),
        status ? badgeStatusVariant(status) : undefined,
        className,
      )}
      {...props}
    />
  );
}

export { Badge, badgeVariants, badgeStatusVariant, badgeStatusVariants };
