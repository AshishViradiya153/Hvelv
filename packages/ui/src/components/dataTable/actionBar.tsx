"use client";

import * as React from "react";
import type { RowData } from "@tanstack/react-table";
import * as ReactDOM from "react-dom";

import { X } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";
import type { Table } from "@hvelv/ui/types/dataTable";

import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { Button } from "../button";
import { Separator } from "../separator";
import { Spinner } from "../spinner";

interface TableActionBarProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  readonly table: Table<TData>;
  readonly visible?: boolean | undefined;
  readonly portalContainer?: Element | DocumentFragment | null | undefined;
  readonly children?: React.ReactNode | undefined;
  /** Full-selection clear (e.g. cross-page selection); defaults to the page-local toggle. */
  readonly onClearSelection?: (() => void) | undefined;
}

function TableActionBar<TData extends RowData>({
  table,
  visible: visibleProp,
  portalContainer: portalContainerProp,
  onClearSelection,
  children,
  className,
  ...props
}: TableActionBarProps<TData>) {
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // Priority 1 via the shared provider: higher-priority Escape owners
  // (e.g. trash-view exit at 5, open menus/dialogs) win; the provider's
  // editable/modal/menu guards replace the old raw listener checks.
  useKeyboardShortcut(
    "escape",
    () => {
      if (onClearSelection) {
        onClearSelection();
      } else {
        table.toggleAllRowsSelected(false);
      }
    },
    { priority: 1 },
  );
  const portalContainer =
    portalContainerProp ?? (mounted ? globalThis.document.body : null);

  if (!portalContainer) return null;

  const visible =
    visibleProp ?? table.getFilteredSelectedRowModel().rows.length > 0;

  return ReactDOM.createPortal(
    visible && (
      <div
        role="toolbar"
        aria-orientation="horizontal"
        aria-label="Bulk actions"
        className={cn(
          "bg-background text-foreground fixed inset-x-0 bottom-6 z-50 mx-auto flex w-fit flex-wrap items-center justify-center gap-1 rounded-md border p-1 shadow-sm",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    ),
    portalContainer,
  );
}

interface TableActionBarActionProps extends React.ComponentProps<
  typeof Button
> {
  readonly tooltip?: string | undefined;
  readonly isPending?: boolean | undefined;
}

function TableActionBarAction({
  size = "sm",
  tooltip,
  isPending,
  disabled,
  className,
  children,
  ...props
}: TableActionBarActionProps) {
  return (
    <Button
      variant="secondary"
      size={size}
      className={cn(
        "border-secondary gap-1.5 border [&>svg]:size-3.5",
        size === "icon" ? "size-7" : "h-7",
        className,
      )}
      disabled={disabled || isPending}
      text={isPending ? <Spinner /> : children}
      tooltip={tooltip}
      {...props}
    />
  );
}

interface ActionBarSelectionProps<TData extends RowData> {
  readonly table: Table<TData>;
  /** Cross-page selection count; defaults to the current-page model count. */
  readonly count?: number | undefined;
  /** Full-selection clear; defaults to the page-local toggle. */
  readonly onClear?: (() => void) | undefined;
}

function TableActionBarSelection<TData extends RowData>({
  table,
  count,
  onClear,
}: ActionBarSelectionProps<TData>) {
  const onClearSelection = React.useCallback(() => {
    if (onClear) {
      onClear();
    } else {
      table.toggleAllRowsSelected(false);
    }
  }, [onClear, table]);
  const selectedCount =
    count ?? table.getFilteredSelectedRowModel().rows.length;

  return (
    <div className="flex h-7 items-center rounded-md border pr-1 pl-2.5">
      <span className="text-xs whitespace-nowrap" aria-live="polite">
        {`${selectedCount} selected`}
      </span>
      <Separator
        orientation="vertical"
        className="mr-1 ml-2 data-[orientation=vertical]:h-4"
      />
      <Button
        variant="ghost"
        size="icon"
        className="size-5"
        onClick={onClearSelection}
        text={<X className="size-3.5" />}
        tooltip="Clear selection"
        aria-label="Clear selection"
        shortcut="Esc"
      />
    </div>
  );
}

export { TableActionBar, TableActionBarAction, TableActionBarSelection };
