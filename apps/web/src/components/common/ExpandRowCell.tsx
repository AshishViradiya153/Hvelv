"use client";

import { memo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Hitbox } from "@hvelv/ui/components/hitbox";
import { ChevronDown, ChevronRight } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

interface ExpandRowCellProps {
  isExpanded: boolean;
  canExpand: boolean;
  onToggle: (e: React.MouseEvent) => void;
  className?: string | undefined;
  disabled?: boolean | undefined;
}

function ExpandRowCellComponent({
  isExpanded,
  canExpand,
  onToggle,
  className,
  disabled = false,
}: ExpandRowCellProps) {
  const { t } = useLingui();

  if (!canExpand) {
    return null;
  }

  return (
    <Hitbox size="lg" position="all" radius="sm">
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        className={cn(
          "flex shrink-0 cursor-pointer items-center justify-center rounded p-0.5 transition-colors",
          isExpanded
            ? "bg-muted text-foreground"
            : "hover:bg-muted text-muted-foreground",
          disabled && "cursor-not-allowed opacity-50",
          className,
        )}
        aria-expanded={isExpanded}
        aria-label={isExpanded ? t`Collapse row` : t`Expand row`}
      >
        {isExpanded ? (
          <ChevronDown className="h-4 w-4" />
        ) : (
          <ChevronRight className="h-4 w-4" />
        )}
      </button>
    </Hitbox>
  );
}

export const ExpandRowCell = memo(ExpandRowCellComponent);
ExpandRowCell.displayName = "ExpandRowCell";
