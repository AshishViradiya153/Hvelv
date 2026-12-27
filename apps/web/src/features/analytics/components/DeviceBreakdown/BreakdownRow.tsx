import type { ReactNode } from "react";

import { Skeleton } from "@hvelv/ui/components/skeleton";

import { formatPercent } from "@/lib/utils/text/format";

interface BreakdownRowProps {
  icon: ReactNode;
  label: string;
  count: number;
  pct: number;
  dotColor?: string | undefined;
  loading?: boolean | undefined;
}

export function BreakdownRow({
  icon,
  label,
  count,
  pct,
  dotColor,
  loading = false,
}: BreakdownRowProps) {
  return (
    <div className="flex items-center gap-2 py-1.5 text-sm">
      {dotColor ? (
        <span
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: dotColor }}
          aria-hidden
        />
      ) : null}
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      <span className="flex w-14 shrink-0 justify-end tabular-nums">
        {loading ? <Skeleton className="h-4 w-10" /> : count.toLocaleString()}
      </span>
      <span className="text-muted-foreground flex w-14 shrink-0 justify-end tabular-nums">
        {loading ? <Skeleton className="h-4 w-10" /> : formatPercent(pct)}
      </span>
    </div>
  );
}
