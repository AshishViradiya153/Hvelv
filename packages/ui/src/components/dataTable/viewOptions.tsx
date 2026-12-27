"use client";

import * as React from "react";
import type { RowData } from "@tanstack/react-table";

import { Settings2 } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";
import type { Table } from "@hvelv/ui/types/dataTable";

import { Button } from "../button";
import { Checkbox } from "../checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../command";
import { Popover, PopoverContent, PopoverTrigger } from "../popover";
import { useCloseWhenDisabled } from "./useCloseWhenDisabled";

interface TableViewOptionsProps<
  TData extends RowData,
> extends React.ComponentProps<typeof PopoverContent> {
  readonly table: Table<TData>;
  readonly disabled?: boolean | undefined;
}

export function TableViewOptions<TData extends RowData>({
  table,
  disabled = false,
  ...props
}: TableViewOptionsProps<TData>) {
  const columns = React.useMemo(
    () =>
      table
        .getAllColumns()
        .filter(
          (column) =>
            typeof column.accessorFn !== "undefined" && column.getCanHide(),
        ),
    [table],
  );

  const listboxId = React.useId();
  const [open, setOpen] = React.useState(false);
  useCloseWhenDisabled(disabled, setOpen);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          aria-label="Toggle columns"
          aria-controls={listboxId}
          aria-expanded={open}
          role="combobox"
          disabled={disabled}
          variant="outline"
          className="ml-auto hidden h-8 font-normal lg:flex"
          icon={<Settings2 className="text-muted-foreground" />}
          text="View"
        />
      </PopoverTrigger>
      <PopoverContent id={listboxId} className="w-44 p-0" {...props}>
        <Command>
          <CommandInput placeholder="Search columns…" />
          <CommandList>
            <CommandEmpty>No columns found.</CommandEmpty>
            <CommandGroup>
              {columns.map((column) => {
                const isVisible = column.getIsVisible();
                const label = column.columnDef.meta?.label ?? column.id;
                return (
                  <CommandItem
                    key={column.id}
                    value={`${column.id} ${label}`}
                    keywords={[label]}
                    data-visible={isVisible ? "" : undefined}
                    onSelect={() => column.toggleVisibility(!isVisible)}
                    className={cn(
                      isVisible
                        ? "bg-accent/60 font-medium"
                        : "text-muted-foreground",
                    )}
                  >
                    <span className="truncate">
                      {label}
                      <span className="sr-only">
                        {isVisible ? " (visible)" : " (hidden)"}
                      </span>
                    </span>
                    <Checkbox
                      checked={isVisible}
                      onCheckedChange={() =>
                        column.toggleVisibility(!isVisible)
                      }
                      onClick={(event) => event.stopPropagation()}
                      aria-label={`Toggle ${label}`}
                      className="ml-auto"
                    />
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
