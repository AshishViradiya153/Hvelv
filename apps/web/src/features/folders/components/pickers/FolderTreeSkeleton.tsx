"use client";

import { useLingui } from "@lingui/react/macro";

import { Checkbox } from "@hvelv/ui/components/checkbox";
import { Folder } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";

interface FolderTreeSkeletonProps {
  rowCount?: number | undefined;
  showRoot?: boolean | undefined;
  embedded?: boolean | undefined;
}

export function FolderTreeSkeleton({
  rowCount = 3,
  showRoot = true,
  embedded = false,
}: FolderTreeSkeletonProps) {
  const { t } = useLingui();
  return (
    <div
      className={
        embedded ? "" : "max-h-[400px] overflow-y-auto rounded-md border p-2"
      }
      aria-busy="true"
      aria-label={t`Loading folders`}
    >
      {showRoot ? (
        <div
          className="flex items-center gap-2 rounded-md px-2 py-1.5"
          aria-busy="true"
        >
          <div className="w-4 shrink-0" />
          <Checkbox checked={false} disabled tabIndex={-1} aria-hidden />
          <Folder className="text-muted-foreground h-4 w-4 shrink-0 opacity-40" />
          <Skeleton className="h-4 w-32" />
        </div>
      ) : null}
      {Array.from({ length: rowCount }).map((_, i) => {
        const depth = i % 3;
        const labelWidth =
          i % 6 === 0
            ? "w-28"
            : i % 6 === 1
              ? "w-36"
              : i % 6 === 2
                ? "w-24"
                : i % 6 === 3
                  ? "w-40"
                  : i % 6 === 4
                    ? "w-32"
                    : "w-44";
        return (
          <div
            key={i}
            className="flex items-center gap-2 rounded-md px-2 py-1.5"
            style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
            aria-busy="true"
          >
            <ExpandRowCell
              isExpanded={false}
              canExpand
              disabled
              onToggle={() => undefined}
            />
            <Checkbox checked={false} disabled tabIndex={-1} aria-hidden />
            <Folder className="text-muted-foreground h-4 w-4 shrink-0 opacity-40" />
            <Skeleton className={cn("h-4", labelWidth)} />
          </div>
        );
      })}
    </div>
  );
}
