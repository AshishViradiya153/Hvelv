"use client";

import * as React from "react";

import { Check, ChevronsUpDown } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { Button } from "./button";
import { Command, CommandGroup, CommandItem, CommandList } from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface PopoverSelectOption<T extends string = string> {
  label: string;
  value: T;
}

interface PopoverSelectProps<T extends string> {
  readonly options: readonly PopoverSelectOption<T>[];
  readonly value: T;
  readonly onValueChange: (value: T) => void;
  readonly variant?: "outline" | "ghost" | undefined;
  readonly className?: string | undefined;
  readonly innerClassName?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly ariaLabel?: string | undefined;
  readonly align?: "start" | "center" | "end" | undefined;
  readonly side?: "top" | "right" | "bottom" | "left" | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
}

/** Single-choice picker for toolbar/button contexts (Button trigger + popover list) instead of a
 * form-style Select; use Select for labelled form fields. */
export function PopoverSelect<T extends string>({
  options,
  value,
  onValueChange,
  variant = "outline",
  className,
  innerClassName,
  disabled = false,
  ariaLabel,
  align,
  side,
  onOpenChange,
}: PopoverSelectProps<T>) {
  const triggerId = React.useId();
  const listboxId = React.useId();
  const [open, setOpen] = React.useState(false);

  const selectedLabel =
    options.find((option) => option.value === value)?.label ?? value;

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange],
  );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          id={triggerId}
          aria-controls={listboxId}
          {...(ariaLabel ? { "aria-label": ariaLabel } : {})}
          variant={variant}
          disabled={disabled}
          className={cn("justify-between", className)}
          innerClassName={cn("justify-between", innerClassName)}
          text={
            <>
              <span className="min-w-0 truncate">{selectedLabel}</span>
              <ChevronsUpDown className="opacity-50" aria-hidden="true" />
            </>
          }
        />
      </PopoverTrigger>
      <PopoverContent
        id={listboxId}
        {...(align ? { align } : {})}
        {...(side ? { side } : {})}
        className="w-(--radix-popover-trigger-width) p-0"
      >
        <Command aria-label={ariaLabel ?? "Select"}>
          <CommandList>
            <CommandGroup>
              {options.map((option) => {
                const isSelected = option.value === value;

                return (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    onSelect={() => {
                      onValueChange(option.value);
                      handleOpenChange(false);
                    }}
                    className={cn(isSelected && "bg-accent font-medium")}
                  >
                    <span className="truncate">{option.label}</span>
                    {isSelected ? (
                      <Check className="ml-auto" aria-hidden="true" />
                    ) : null}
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
