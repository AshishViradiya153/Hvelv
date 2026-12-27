"use client";

import { Fragment, type ReactNode } from "react";

import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@hvelv/ui/components/contextMenu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import {
  isSeparator,
  isSubmenu,
  type DropdownItemOption,
  type DropdownOption,
} from "./DropdownSelect";

function renderItem(
  item: DropdownItemOption,
  onAction: (value: string) => void,
): ReactNode {
  const menuItem = (
    <ContextMenuItem
      disabled={item.disabled}
      variant={
        item.itemVariant === "destructive" || item.destructive
          ? "destructive"
          : "default"
      }
      className={item.className}
      onSelect={() => onAction(item.value)}
    >
      {item.icon}
      <span>{item.label}</span>
    </ContextMenuItem>
  );
  if (!item.tooltip) return menuItem;
  // Disabled radix items swallow pointer events; the span wrapper keeps the
  // explanatory tooltip hoverable (upgrade/admin-only reasons).
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="block">{menuItem}</span>
      </TooltipTrigger>
      <TooltipContent>{item.tooltip}</TooltipContent>
    </Tooltip>
  );
}

/** DropdownSelect-shaped options as context-menu items (shared builder + dispatch). */
export function RowActionContextMenuItems({
  options,
  onAction,
}: {
  options: DropdownOption[];
  onAction: (value: string) => void;
}) {
  return (
    <>
      {options.map((option) => {
        if (isSeparator(option)) {
          return <ContextMenuSeparator key={option.id} />;
        }
        if (isSubmenu(option)) {
          return (
            <ContextMenuSub key={option.id}>
              <ContextMenuSubTrigger disabled={option.disabled}>
                {option.icon}
                <span>{option.label}</span>
              </ContextMenuSubTrigger>
              <ContextMenuSubContent>
                {option.items.map((item) => (
                  <Fragment key={item.value}>
                    {renderItem(item, onAction)}
                  </Fragment>
                ))}
              </ContextMenuSubContent>
            </ContextMenuSub>
          );
        }
        return (
          <Fragment key={option.value}>{renderItem(option, onAction)}</Fragment>
        );
      })}
    </>
  );
}
