"use client";

import * as React from "react";

import { X, type LucideIcon } from "@hvelv/ui/components/icons";

function preventBlur(event: React.MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export interface PillChipProps {
  readonly value: string;
  readonly icon: LucideIcon;
  readonly onRemove: () => void;
}

export function PillChip({ value, icon: Icon, onRemove }: PillChipProps) {
  return (
    <span className="group bg-muted text-foreground inline-flex max-w-[240px] items-center gap-1 rounded px-1.5 py-0.5 text-xs leading-none">
      <button
        type="button"
        aria-label={`Remove ${value}`}
        className="text-muted-foreground hover:text-destructive focus-visible:ring-ring/60 relative flex size-6 shrink-0 items-center justify-center rounded-sm focus-visible:ring-2 focus-visible:outline-none"
        onMouseDown={preventBlur}
        onClick={(event) => {
          preventBlur(event);
          onRemove();
        }}
      >
        <Icon
          className="size-3 transition-opacity group-focus-within:opacity-0 group-hover:opacity-0"
          aria-hidden="true"
        />
        <X
          className="text-destructive absolute size-3.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          aria-hidden="true"
        />
      </button>
      <span className="min-w-0 truncate">{value}</span>
    </span>
  );
}
