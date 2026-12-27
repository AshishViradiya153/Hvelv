import { cn } from "@hvelv/ui/lib/utils";

import { Skeleton } from "../skeleton";

export function TableSectionHeader({
  icon: Icon,
  title,
  count,
  countSkeleton = false,
  "aria-busy": ariaBusy,
  className,
}: {
  icon?:
    | React.ComponentType<{
        className?: string | undefined;
        size?: number | undefined;
      }>
    | undefined;
  title: React.ReactNode;
  count?: number | undefined;
  countSkeleton?: boolean | undefined;
  "aria-busy"?: boolean | undefined;
  className?: string | undefined;
}) {
  return (
    <div
      aria-busy={ariaBusy}
      className={cn("mb-4 flex min-w-0 items-center gap-2", className)}
    >
      {Icon ? (
        <Icon className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden />
      ) : null}
      <h3 className="text-foreground min-w-0">
        {title}
        {countSkeleton ? (
          <Skeleton className="ml-1.5 inline-block h-4 w-8" />
        ) : count !== undefined ? (
          <span className="text-muted-foreground font-normal"> ({count})</span>
        ) : null}
      </h3>
    </div>
  );
}
