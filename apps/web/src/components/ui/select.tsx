import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Native `<select>` styled to match the other form controls (no Radix select).
 * `className` is applied to the relative wrapper, so sizing classes such as
 * `w-40` size the whole control; the `<select>` fills it.
 */
function NativeSelect({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <div
      data-slot="native-select"
      className={cn("relative inline-flex", className)}
    >
      <select
        data-slot="native-select-trigger"
        className="flex h-9 w-full appearance-none items-center justify-between whitespace-nowrap rounded-md border border-input bg-background px-3 py-2 pr-8 text-sm shadow-sm transition-colors focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-popover [&>option]:text-popover-foreground"
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

export { NativeSelect };
