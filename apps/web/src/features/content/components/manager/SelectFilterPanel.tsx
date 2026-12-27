"use client";

import { useMemo, useState } from "react";

import { Checkbox } from "@hvelv/ui/components/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@hvelv/ui/components/command";
import { TagColorDot } from "@hvelv/ui/components/tagColorDot";

type SelectFilterOption = {
  id: string;
  name: string;
  color?: string | null | undefined;
};

type SelectFilterPanelProps = {
  options: SelectFilterOption[];
  searchPlaceholder: string;
  emptyLabel: string;
  showColorDot?: boolean | undefined;
} & (
  | {
      multiple?: false | undefined;
      selectedId?: string | undefined;
      onSelect: (id: string) => void;
    }
  | { multiple: true; selectedIds: string[]; onToggle: (id: string) => void }
);

export function SelectFilterPanel(props: SelectFilterPanelProps) {
  const {
    options,
    searchPlaceholder,
    emptyLabel,
    showColorDot = false,
  } = props;
  const [search, setSearch] = useState("");

  const searchIndex = useMemo(
    () =>
      options.map((option) => ({
        option,
        name: option.name.toLowerCase(),
      })),
    [options],
  );

  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return options;
    return searchIndex.flatMap((item) =>
      item.name.includes(query) ? [item.option] : [],
    );
  }, [options, search, searchIndex]);

  const isSelected = (id: string) =>
    props.multiple ? props.selectedIds.includes(id) : props.selectedId === id;

  return (
    <div className="w-64">
      <Command shouldFilter={false}>
        <CommandInput
          placeholder={searchPlaceholder}
          value={search}
          onValueChange={setSearch}
        />
        <CommandList className="max-h-72">
          {filteredOptions.length === 0 ? (
            <CommandEmpty>{emptyLabel}</CommandEmpty>
          ) : null}
          <CommandGroup>
            {filteredOptions.map((option) => {
              const selected = isSelected(option.id);
              return (
                <CommandItem
                  key={option.id}
                  value={option.id}
                  onSelect={() =>
                    props.multiple
                      ? props.onToggle(option.id)
                      : props.onSelect(option.id)
                  }
                >
                  <div className="flex w-full items-center gap-2">
                    {showColorDot ? (
                      <TagColorDot color={option.color} size="sm" />
                    ) : null}
                    <Checkbox
                      checked={selected}
                      tabIndex={-1}
                      aria-hidden
                      className="pointer-events-none"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {option.name}
                    </span>
                  </div>
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      </Command>
    </div>
  );
}
