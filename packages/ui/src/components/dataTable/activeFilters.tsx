"use client";

import * as React from "react";
import * as ReactDOM from "react-dom";

import { FilterX, ListFilter, X } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { Badge } from "../badge";
import { Button } from "../button";
import { Separator } from "../separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "../tooltip";

export type TableActiveFilter = {
  id: string;
  label: React.ReactNode;
  tooltip?: string | undefined;
  removeTooltip?: string | undefined;
  onRemove: () => void;
};

interface TableActiveFiltersProps extends React.ComponentProps<"div"> {
  readonly items: TableActiveFilter[];
  readonly visible?: boolean | undefined;
  readonly onClearAll?: (() => void) | undefined;
  readonly clearAllTooltip?: string | undefined;
  readonly filtersLabel?: React.ReactNode | undefined;
  readonly filtersTooltip?: string | undefined;
  readonly portalContainer?: Element | DocumentFragment | null | undefined;
}

function TableActiveFilterChip({
  label,
  tooltip,
  removeTooltip = "Remove filter",
  onRemove,
}: {
  label: React.ReactNode;
  tooltip?: string | undefined;
  removeTooltip?: string | undefined;
  onRemove: () => void;
}) {
  const labelContent = <span className="truncate">{label}</span>;

  return (
    <Badge
      variant="secondary"
      className="border-secondary bg-background hover:bg-accent h-7 max-w-64 gap-0.5 rounded-md border py-0 pr-0.5 pl-2 font-normal"
    >
      {tooltip ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="min-w-0 cursor-default truncate">
              {labelContent}
            </span>
          </TooltipTrigger>
          <TooltipContent side="top">{tooltip}</TooltipContent>
        </Tooltip>
      ) : (
        labelContent
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-5 shrink-0"
        onClick={onRemove}
        icon={<X className="size-3.5" />}
        tooltip={removeTooltip}
        aria-label={removeTooltip}
      />
    </Badge>
  );
}

function TableActiveFilters({
  items,
  visible: visibleProp,
  onClearAll,
  clearAllTooltip = "Clear all filters",
  filtersLabel = "Filters",
  filtersTooltip = "Active table filters",
  portalContainer: portalContainerProp,
  className,
  ...props
}: TableActiveFiltersProps) {
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const portalContainer =
    portalContainerProp ?? (mounted ? globalThis.document.body : null);

  if (!portalContainer) return null;

  const visible = visibleProp ?? items.length > 0;

  return ReactDOM.createPortal(
    visible && items.length > 0 ? (
      <div
        role="region"
        aria-label={
          typeof filtersLabel === "string" ? filtersLabel : "Active filters"
        }
        className={cn(
          "bg-background text-foreground fixed inset-x-0 bottom-6 z-50 mx-auto flex w-fit max-w-[min(100vw-2rem,48rem)] flex-wrap items-center justify-center gap-1.5 rounded-md border p-1.5 shadow-sm",
          className,
        )}
        {...props}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="text-muted-foreground flex h-7 shrink-0 cursor-default items-center gap-1.5 px-1 text-xs font-medium">
              <ListFilter className="size-3.5 shrink-0" aria-hidden />
              <span>{filtersLabel}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">{filtersTooltip}</TooltipContent>
        </Tooltip>
        <Separator
          orientation="vertical"
          className="data-[orientation=vertical]:h-5"
        />
        <div className="flex flex-wrap items-center gap-1">
          {items.map((item) => (
            <TableActiveFilterChip
              key={item.id}
              label={item.label}
              tooltip={item.tooltip}
              removeTooltip={item.removeTooltip}
              onRemove={item.onRemove}
            />
          ))}
        </div>
        {onClearAll ? (
          <>
            <Separator
              orientation="vertical"
              className="data-[orientation=vertical]:h-5"
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="border-secondary size-7 shrink-0 border"
              onClick={onClearAll}
              icon={<FilterX className="size-3.5" />}
              tooltip={clearAllTooltip}
              aria-label={clearAllTooltip}
            />
          </>
        ) : null}
      </div>
    ) : null,
    portalContainer,
  );
}

export { TableActiveFilterChip, TableActiveFilters };
