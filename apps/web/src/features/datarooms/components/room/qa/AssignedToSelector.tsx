"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@hvelv/ui/components/command";
import { Check, ChevronDown } from "@hvelv/ui/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import { cn } from "@hvelv/ui/lib/utils";

type AssigneeOption = {
  label: string;
  value: string;
  userId: string | null;
};

type AssignedToSelectorProps = {
  value: string;
  options: AssigneeOption[];
  onValueChange: (value: string) => void;
  /** Server-searched: report the query; `options` is already filtered. */
  onSearchChange?: ((query: string) => void) | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
  align?: "start" | "center" | undefined;
};

export function AssignedToSelector({
  value,
  options,
  onValueChange,
  onSearchChange,
  className,
  disabled = false,
  align = "center",
}: AssignedToSelectorProps) {
  const { t } = useLingui();
  const [open, setOpen] = React.useState(false);
  const selectedOption = options.find((opt) => opt.value === value);
  const selectedLabel = selectedOption?.label || value;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) onSearchChange?.("");
  };

  return (
    <div className="flex items-center justify-center">
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className="focus:ring-ring inline-flex cursor-pointer items-center rounded-sm transition-opacity hover:opacity-80 focus:ring-2 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t`Change assignment to ${selectedLabel}`}
          >
            <Badge
              variant="outline"
              className={cn(
                "pointer-events-none inline-flex items-center gap-1.5",
                className,
              )}
            >
              <span className="shrink-0">{selectedLabel}</span>
              <ChevronDown className="text-muted-foreground h-3 w-3 shrink-0 opacity-70" />
            </Badge>
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[250px] p-0" align={align}>
          <Command shouldFilter={!onSearchChange}>
            <CommandInput
              placeholder={t`Search members...`}
              {...(onSearchChange ? { onValueChange: onSearchChange } : {})}
            />
            <CommandList>
              <CommandEmpty>{t`No members found.`}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => {
                  const isSelected = option.value === value;
                  return (
                    <CommandItem
                      key={option.value}
                      value={option.label}
                      onSelect={() => {
                        if (option.value !== value) {
                          onValueChange(option.value);
                        }
                        onSearchChange?.("");
                        setOpen(false);
                      }}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          isSelected ? "opacity-100" : "opacity-0",
                        )}
                      />
                      {option.label}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
