"use client";

import { cn } from "@hvelv/ui/lib/utils";

type Props = {
  name: string;
  depth: number;
  collapsed?: boolean | undefined;
};

/** Sections hold folders only — never documents. */
export function SectionRow({ name, depth, collapsed }: Props) {
  if (collapsed) return null;
  return (
    <div
      className={cn(
        "text-muted-foreground pointer-events-none truncate px-2 pt-3 pb-1 text-xs font-semibold tracking-wide uppercase",
      )}
      style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
      role="presentation"
    >
      {name}
    </div>
  );
}
