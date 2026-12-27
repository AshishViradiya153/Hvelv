"use client";

import { useId, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { Input } from "@hvelv/ui/components/input";
import { cn } from "@hvelv/ui/lib/utils";

export type FilterCheckboxOption<T extends string = string> = {
  value: T;
  label: string;
};

function sortFilterOptionsByLabel<T extends string>(
  options: FilterCheckboxOption<T>[],
): FilterCheckboxOption<T>[] {
  return options.toSorted((a, b) =>
    a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
  );
}

type FilterCheckboxListProps<T extends string = string> = {
  options: FilterCheckboxOption<T>[];
  selected: ReadonlySet<T>;
  onToggle: (value: T) => void;
  onClear?: (() => void) | undefined;
  clearLabel: string;
  clearDisabled?: boolean | undefined;
  className?: string | undefined;
  onSearchChange?: ((query: string) => void) | undefined;
  searchPlaceholder?: string | undefined;
  emptyLabel?: string | undefined;
};

export function FilterCheckboxList<T extends string = string>({
  options,
  selected,
  onToggle,
  onClear,
  clearLabel,
  clearDisabled = false,
  className,
  onSearchChange,
  searchPlaceholder,
  emptyLabel,
}: FilterCheckboxListProps<T>) {
  const { t } = useLingui();
  const resolvedSearchPlaceholder = searchPlaceholder ?? t`Search…`;
  const sortedOptions = sortFilterOptionsByLabel(options);
  const searchId = useId();
  const [query, setQuery] = useState("");

  return (
    <div className={cn("flex min-w-52 flex-col gap-1 border-l p-2", className)}>
      {onSearchChange ? (
        <Input
          id={searchId}
          value={query}
          placeholder={resolvedSearchPlaceholder}
          aria-label={resolvedSearchPlaceholder}
          onChange={(event) => {
            setQuery(event.target.value);
            onSearchChange(event.target.value);
          }}
        />
      ) : null}
      <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
        {sortedOptions.length === 0 && emptyLabel ? (
          <p className="text-muted-foreground px-2 py-1.5 text-center text-xs">
            {emptyLabel}
          </p>
        ) : null}
        {sortedOptions.map((option) => {
          const isSelected = selected.has(option.value);
          return (
            <label
              key={option.value}
              className="hover:bg-accent flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm"
            >
              <Checkbox
                checked={isSelected}
                onCheckedChange={() => onToggle(option.value)}
                aria-label={option.label}
              />
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
            </label>
          );
        })}
      </div>
      {onClear ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1 w-full"
          onClick={onClear}
          disabled={clearDisabled}
          text={clearLabel}
        />
      ) : null}
    </div>
  );
}
