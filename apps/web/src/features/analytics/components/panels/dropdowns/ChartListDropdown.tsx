"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@hvelv/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { ChevronDown, ChevronUp, List } from "@hvelv/ui/components/icons";

interface ChartListDropdownProps {
  triggerLabel: string;
  title: string;
  align?: "start" | "center" | "end" | undefined;
  wide?: boolean | undefined;
  headerAction?: ReactNode | undefined;
  children: ReactNode;
}

export function ChartListDropdown({
  triggerLabel,
  title,
  align = "end",
  wide = false,
  headerAction,
  children,
}: ChartListDropdownProps) {
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          className="p-0"
          aria-label={triggerLabel}
          icon={<List className="h-3.5 w-3.5" />}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className={wide ? "w-64" : "w-56"}>
        <DropdownMenuLabel className="flex items-center justify-between text-xs">
          <span>{title}</span>
          {headerAction}
        </DropdownMenuLabel>
        <div className="max-h-[300px] space-y-1 overflow-y-auto px-2 py-1.5">
          {children}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface ChartListSortButtonProps {
  ascending: boolean;
  onToggle: () => void;
  ascendingLabel: string;
  descendingLabel: string;
}

export function ChartListSortButton({
  ascending,
  onToggle,
  ascendingLabel,
  descendingLabel,
}: ChartListSortButtonProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      className="hover:bg-accent flex h-6 w-6 items-center justify-center rounded transition-colors"
      aria-label={ascending ? descendingLabel : ascendingLabel}
    >
      {ascending ? (
        <ChevronUp className="text-muted-foreground h-3.5 w-3.5" />
      ) : (
        <ChevronDown className="text-muted-foreground h-3.5 w-3.5" />
      )}
    </button>
  );
}
