"use client";

import * as React from "react";

import { cn } from "@hvelv/ui/lib/utils";

import { Badge } from "./badge";
import { Checkbox } from "./checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Check, ChevronsUpDown } from "./icons";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type FacetedSelection<Multiple extends boolean> = Multiple extends true
  ? string[]
  : string;

interface FacetedContextValue<Multiple extends boolean = boolean> {
  value?: FacetedSelection<Multiple> | undefined;
  onItemSelect?: ((value: string) => void) | undefined;
  multiple?: Multiple | undefined;
}

const FacetedContext = React.createContext<FacetedContextValue<boolean> | null>(
  null,
);

function useFacetedContext(name: string) {
  const context = React.useContext(FacetedContext);
  if (!context) {
    throw new Error(`\`${name}\` must be within Faceted`);
  }
  return context;
}

interface FacetedProps<
  Multiple extends boolean = false,
> extends React.ComponentProps<typeof Popover> {
  readonly value?: FacetedSelection<Multiple> | undefined;
  readonly onValueChange?:
    ((value: FacetedSelection<Multiple> | undefined) => void) | undefined;
  readonly children?: React.ReactNode | undefined;
  readonly multiple?: Multiple | undefined;
}

function Faceted<Multiple extends boolean = false>(
  props: FacetedProps<Multiple>,
) {
  const {
    open: openProp,
    onOpenChange: onOpenChangeProp,
    value,
    onValueChange,
    children,
    multiple = false,
    ...facetedProps
  } = props;

  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : uncontrolledOpen;

  const onOpenChange = React.useCallback(
    (newOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(newOpen);
      }
      onOpenChangeProp?.(newOpen);
    },
    [isControlled, onOpenChangeProp],
  );

  const onItemSelect = React.useCallback(
    (selectedValue: string) => {
      if (!onValueChange) return;

      if (multiple) {
        const currentValue: string[] = Array.isArray(value) ? value : [];
        const newValue = currentValue.includes(selectedValue)
          ? currentValue.filter((v) => v !== selectedValue)
          : [...currentValue, selectedValue];
        onValueChange(newValue as FacetedSelection<Multiple>);
      } else {
        if (value === selectedValue) {
          onValueChange(undefined);
        } else {
          onValueChange(selectedValue as FacetedSelection<Multiple>);
        }
        onOpenChange(false);
      }
    },
    [multiple, value, onValueChange, onOpenChange],
  );

  const contextValue = React.useMemo<FacetedContextValue<typeof multiple>>(
    () => ({ value, onItemSelect, multiple }),
    [value, onItemSelect, multiple],
  );

  return (
    <FacetedContext.Provider value={contextValue}>
      <Popover open={open} onOpenChange={onOpenChange} {...facetedProps}>
        {children}
      </Popover>
    </FacetedContext.Provider>
  );
}

function FacetedTrigger(props: React.ComponentProps<typeof PopoverTrigger>) {
  const { className, children, ...triggerProps } = props;

  return (
    <PopoverTrigger
      {...triggerProps}
      className={cn("justify-between text-left", className)}
    >
      {children}
    </PopoverTrigger>
  );
}

interface FacetedBadgeListProps extends React.ComponentProps<"div"> {
  readonly options?: { label: string; value: string }[] | undefined;
  readonly max?: number | undefined;
  readonly badgeClassName?: string | undefined;
  readonly placeholder?: string | undefined;
}

const EMPTY_FACETED_OPTIONS: { label: string; value: string }[] = [];

function FacetedBadgeList(props: FacetedBadgeListProps) {
  const {
    options = EMPTY_FACETED_OPTIONS,
    max = 2,
    placeholder,
    className,
    badgeClassName,
    ...badgeListProps
  } = props;

  const resolvedPlaceholder = placeholder ?? "Select options…";
  const context = useFacetedContext("FacetedBadgeList");
  const values = Array.isArray(context.value)
    ? context.value
    : [context.value].filter((v): v is string => v != null);

  const getLabel = React.useCallback(
    (value: string) => {
      const option = options.find((opt) => opt.value === value);
      return option?.label ?? value;
    },
    [options],
  );

  if (values.length === 0) {
    return (
      <div
        {...badgeListProps}
        className="text-muted-foreground flex w-full items-center gap-1"
      >
        {resolvedPlaceholder}
        <ChevronsUpDown
          className="ml-auto size-4 shrink-0 opacity-50"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <div
      {...badgeListProps}
      className={cn("flex flex-wrap items-center gap-1", className)}
    >
      {values.length > max ? (
        <Badge
          variant="secondary"
          className={cn("rounded-sm px-1 font-normal", badgeClassName)}
        >
          {`${values.length} selected`}
        </Badge>
      ) : (
        values.map((value) => (
          <Badge
            key={value}
            variant="secondary"
            className={cn("rounded-sm px-1 font-normal", badgeClassName)}
          >
            <span className="truncate">{getLabel(value)}</span>
          </Badge>
        ))
      )}
    </div>
  );
}

function FacetedContent(
  props: React.ComponentProps<typeof PopoverContent> & {
    /** Pass through to the inner cmdk root, e.g. `shouldFilter={false}`. */
    shouldFilter?: boolean | undefined;
  },
) {
  const { className, children, shouldFilter, ...contentProps } = props;

  return (
    <PopoverContent
      {...contentProps}
      align="start"
      aria-label={contentProps["aria-label"] ?? "Options"}
      className={cn(
        "w-[200px] origin-(--radix-popover-content-transform-origin) p-0",
        className,
      )}
    >
      <Command
        shouldFilter={shouldFilter ?? true}
        aria-label={contentProps["aria-label"] ?? "Options"}
        label={contentProps["aria-label"] ?? "Options"}
      >
        {children}
      </Command>
    </PopoverContent>
  );
}

const FacetedInput = CommandInput;

function FacetedList(props: React.ComponentProps<typeof CommandList>) {
  const context = React.useContext(FacetedContext);
  return (
    <CommandList
      aria-multiselectable={context?.multiple ? "true" : undefined}
      className="max-h-75 scroll-py-1 overflow-x-hidden overflow-y-auto"
      {...props}
    />
  );
}

function FacetedEmpty(props: React.ComponentProps<typeof CommandEmpty>) {
  // cmdk forces role="presentation" on the inner element, so the announcer wraps it.
  return (
    <div role="status" aria-live="polite" className="contents">
      <CommandEmpty {...props} />
    </div>
  );
}

const FacetedGroup = CommandGroup;

interface FacetedItemProps extends React.ComponentProps<typeof CommandItem> {
  readonly value: string;
}

function FacetedItem(props: FacetedItemProps) {
  const { value, onSelect, className, children, ...itemProps } = props;
  const context = useFacetedContext("FacetedItem");

  const isSelected = context.multiple
    ? Array.isArray(context.value) && context.value.includes(value)
    : context.value === value;

  const onItemSelect = React.useCallback(
    (currentValue: string) => {
      if (onSelect) {
        onSelect(currentValue);
      } else if (context.onItemSelect) {
        context.onItemSelect(currentValue);
      }
    },
    [onSelect, context],
  );

  return (
    <CommandItem
      className={cn("gap-2", className)}
      data-committed={isSelected ? "" : undefined}
      onSelect={() => onItemSelect(value)}
      {...itemProps}
    >
      {context.multiple ? (
        <Checkbox
          checked={isSelected}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none"
        />
      ) : isSelected ? (
        <Check aria-hidden="true" />
      ) : null}
      {children}
      {isSelected ? <span className="sr-only">selected</span> : null}
    </CommandItem>
  );
}

export {
  Faceted,
  FacetedBadgeList,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedList,
  FacetedTrigger,
};
