import type { ReactNode } from "react";

import { cn } from "@hvelv/ui/lib/utils";

const FILTER_MENU_ITEM_CLASS =
  "hover:bg-accent rounded-md px-3 py-2 text-left text-sm w-full";

export function FilterPopoverMenuColumn({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <div className={cn("flex min-w-40 flex-col border-r p-1", className)}>
      {children}
    </div>
  );
}

type FilterPopoverMenuItemProps = {
  children: ReactNode;
  selected?: boolean | undefined;
  muted?: boolean | undefined;
  toggle?: boolean | undefined;
  onClick: () => void;
};

export function FilterPopoverMenuItem({
  children,
  selected,
  muted,
  toggle,
  onClick,
}: FilterPopoverMenuItemProps) {
  return (
    <button
      type="button"
      aria-pressed={toggle ? selected : undefined}
      className={cn(
        FILTER_MENU_ITEM_CLASS,
        selected && "bg-accent",
        muted && "text-muted-foreground",
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
