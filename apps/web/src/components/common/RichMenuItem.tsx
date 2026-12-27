"use client";

import type { ReactNode } from "react";

import { DropdownMenuItem } from "@hvelv/ui/components/dropdownMenu";

export function RichMenuItem({
  icon,
  title,
  description,
  onSelect,
  disabled,
  right,
}: {
  icon: ReactNode;
  title: string;
  description?: string | undefined;
  onSelect?: (() => void) | undefined;
  disabled?: boolean | undefined;
  right?: ReactNode | undefined;
}) {
  return (
    <DropdownMenuItem
      {...(onSelect !== undefined ? { onSelect } : {})}
      {...(disabled !== undefined ? { disabled } : {})}
      className="flex flex-col items-start gap-2.5 px-2 py-2"
    >
      <span className="flex w-full items-center justify-between">
        <span className="bg-muted flex shrink-0 items-center justify-center [&_svg]:size-5">
          {icon}
        </span>
        {right && (
          <span className="flex shrink-0 items-center gap-1.5">{right}</span>
        )}
      </span>
      <div className="flex flex-col gap-1">
        <span className="text-sm leading-snug">{title}</span>
        {description && (
          <span className="text-muted-foreground text-xs leading-snug">
            {description}
          </span>
        )}
      </div>
    </DropdownMenuItem>
  );
}
