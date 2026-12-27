"use client";

import type { ReactNode } from "react";

import { Hitbox } from "@hvelv/ui/components/hitbox";
import { ChevronDown, ChevronRight } from "@hvelv/ui/components/icons";

export interface Props {
  title: string;
  aside?: ReactNode | undefined;
  open: boolean;
  collapseLabel: string;
  expandLabel: string;
  onToggle: () => void;
  children: ReactNode;
}

export function CollapsibleTaskSection({
  title,
  aside,
  open,
  collapseLabel,
  expandLabel,
  onToggle,
  children,
}: Props) {
  return (
    <div className="pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="text-sm font-medium">{title}</div>
          {aside}
        </div>
        <Hitbox size="sm" radius="full">
          <button
            type="button"
            onClick={onToggle}
            className="text-muted-foreground hover:text-foreground hover:bg-muted/60 inline-flex size-7 items-center justify-center rounded-full transition-colors"
            aria-expanded={open}
            aria-label={open ? collapseLabel : expandLabel}
          >
            {open ? (
              <ChevronDown className="size-3.5" aria-hidden />
            ) : (
              <ChevronRight className="size-3.5" aria-hidden />
            )}
          </button>
        </Hitbox>
      </div>

      {open ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}
