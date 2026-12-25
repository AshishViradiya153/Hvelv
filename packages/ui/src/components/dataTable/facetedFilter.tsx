"use client";

import * as React from "react";
import type { RowData } from "@tanstack/react-table";

import { PlusCircle, XCircle } from "@hvelv/ui/components/icons";
import type { Column, Option } from "@hvelv/ui/types/dataTable";

import { Badge } from "../badge";
import { Button } from "../button";
import { Checkbox } from "../checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "../command";
import { Popover, PopoverContent, PopoverTrigger } from "../popover";
import { Separator } from "../separator";

interface TableFacetedFilterProps<TData extends RowData, TValue> {
  readonly column?: Column<TData, TValue> | undefined;
  readonly title?: string | undefined;
  readonly options: Option[];
  readonly multiple?: boolean | undefined;
  readonly onSearchChange?: ((query: string) => void) | undefined;
  readonly optionsTruncatedHint?: string | undefined;
}

export function TableFacetedFilter<TData extends RowData, TValue>({
  column,
  title,
  options,
  multiple,
  onSearchChange,
  optionsTruncatedHint,
}: TableFacetedFilterProps<TData, TValue>) {
  const [open, setOpen] = React.useState(false);

  const columnFilterValue = column?.getFilterValue();
  const selectedValues = React.useMemo(
    () => new Set(Array.isArray(columnFilterValue) ? columnFilterValue : []),
    [columnFilterValue],
  );

  const onItemSelect = React.useCallback(
    (option: Option, isSelected: boolean) => {
      if (!column) return;

      if (multiple) {
        const newSelectedValues = new Set(selectedValues);
        if (isSelected) {
          newSelectedValues.delete(option.value);
        } else {
          newSelectedValues.add(option.value);
        }
        const filterValues = Array.from(newSelectedValues);
        column.setFilterValue(filterValues.length ? filterValues : undefined);
      } else {
        column.setFilterValue(isSelected ? undefined : [option.value]);
        setOpen(false);
      }
    },
    [column, multiple, selectedValues],
  );

  const onReset = React.useCallback(
    (event?: React.MouseEvent) => {
      event?.stopPropagation();
      column?.setFilterValue(undefined);
    },
    [column],
  );

  const selectedOptions = React.useMemo(() => {
    const known = new Map(options.map((option) => [option.value, option]));
    return Array.from(selectedValues, (value) => {
      const key = String(value);
      return known.get(key) ?? { value: key, label: key };
    });
  }, [selectedValues, options]);
  const listed = React.useMemo(() => {
    if (!onSearchChange) return options;
    const shown = new Set(options.map((option) => option.value));
    return [
      ...selectedOptions.filter((option) => !shown.has(option.value)),
      ...options,
    ];
  }, [onSearchChange, options, selectedOptions]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span className="relative inline-flex">
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="border-dashed font-normal"
            icon={
              selectedValues.size > 0 ? (
                <span aria-hidden="true" className="inline-block size-4" />
              ) : (
                <PlusCircle aria-hidden="true" />
              )
            }
            text={
              <>
                {title}
                {selectedValues.size > 0 && (
                  <>
                    <Separator
                      orientation="vertical"
                      className="mx-0.5 data-[orientation=vertical]:h-4"
                    />
                    <Badge
                      variant="secondary"
                      className="rounded-sm px-1 font-normal lg:hidden"
                    >
                      {selectedValues.size}
                    </Badge>
                    <div className="hidden items-center gap-1 lg:flex">
                      {selectedValues.size > 2 ? (
                        <Badge
                          variant="secondary"
                          className="rounded-sm px-1 font-normal"
                        >
                          {`${selectedValues.size} selected`}
                        </Badge>
                      ) : (
                        selectedOptions.map((option) => (
                          <Badge
                            variant="secondary"
                            key={option.value}
                            className="rounded-sm px-1 font-normal"
                          >
                            {option.label}
                          </Badge>
                        ))
                      )}
                    </div>
                  </>
                )}
              </>
            }
          />
        </PopoverTrigger>
        {selectedValues.size > 0 ? (
          <button
            type="button"
            aria-label={`Clear ${title ?? "Filter"} filter`}
            className="focus-visible:ring-ring/70 absolute top-1/2 left-1 -translate-y-1/2 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:outline-none"
            onClick={onReset}
          >
            <XCircle aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </span>
      <PopoverContent className="w-50 p-0" align="start">
        <Command shouldFilter={!onSearchChange} aria-label={title ?? "Filter"}>
          <CommandInput
            aria-label={title ?? "Filter"}
            {...(title ? { placeholder: title } : {})}
            {...(onSearchChange ? { onValueChange: onSearchChange } : {})}
          />
          <CommandList
            className="max-h-full"
            aria-multiselectable={multiple ? "true" : undefined}
          >
            <CommandEmpty>No results</CommandEmpty>
            {onSearchChange && optionsTruncatedHint ? (
              <div className="text-muted-foreground border-border border-b px-2 py-1.5 text-xs">
                {optionsTruncatedHint}
              </div>
            ) : null}
            <CommandGroup className="max-h-75 scroll-py-1 overflow-x-hidden overflow-y-auto">
              {listed.map((option) => {
                const isSelected = selectedValues.has(option.value);

                return (
                  <CommandItem
                    key={option.value}
                    onSelect={() => onItemSelect(option, isSelected)}
                  >
                    <Checkbox
                      checked={isSelected}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="pointer-events-none"
                    />
                    {isSelected ? (
                      <span className="sr-only">selected</span>
                    ) : null}
                    {option.icon && <option.icon />}
                    <span className="truncate">{option.label}</span>
                    {option.count && (
                      <span className="ml-auto font-mono text-xs">
                        {option.count}
                      </span>
                    )}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {selectedValues.size > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    onSelect={() => onReset()}
                    className="justify-center text-center"
                  >
                    Clear filters
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
