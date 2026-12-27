"use client";

import { useLingui } from "@lingui/react/macro";

import { Download, EyeOff, Folder } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";

export function PermissionRowSkeleton({ index }: { index: number }) {
  const { t } = useLingui();
  return (
    <div
      className={`flex items-center gap-2 rounded-md py-1.5 pr-2 ${
        index === 2 ? "pl-8" : "px-2"
      }`}
      aria-busy="true"
    >
      <ExpandRowCell
        isExpanded={false}
        canExpand
        disabled
        onToggle={() => undefined}
      />
      <Folder className="text-muted-foreground h-4 w-4 shrink-0" />
      <Skeleton className="h-4 w-32 flex-1" />
      <ToggleGroup type="multiple" value={[]} onValueChange={() => undefined}>
        <ToggleGroupItem
          value="view"
          aria-label={t`Toggle view`}
          size="sm"
          disabled
          className="bg-muted text-muted-foreground px-2"
        >
          <EyeOff className="h-4 w-4" />
        </ToggleGroupItem>
        <div className="bg-border h-4 w-px" />
        <ToggleGroupItem
          value="download"
          aria-label={t`Toggle download`}
          size="sm"
          disabled
          className="bg-muted text-muted-foreground px-2"
        >
          <Download className="h-4 w-4 opacity-50" />
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}
