"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Plus } from "@hvelv/ui/components/icons";

import { Button } from "./button";
import {
  Faceted,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedList,
  FacetedTrigger,
} from "./faceted";
import { TagBadge } from "./tagBadge";

const EMPTY_TAG_VALUE: string[] = [];

function TagOptionListLabel({ option }: { option: TagOption }) {
  const primary = option.optionLabel ?? option.name;

  if (!option.description) {
    return <span className="text-sm">{primary}</span>;
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-0.5">
      <span className="text-sm">{primary}</span>
      <span className="text-muted-foreground truncate text-xs">
        {option.description}
      </span>
    </div>
  );
}

export interface TagOption {
  id: string;
  /** Shown on selected chips and as the default list label. */
  name: string;
  color?: string | null | undefined;
  /** When set, shown in the dropdown list instead of `name`. */
  optionLabel?: string | undefined;
  /** Secondary line in the dropdown list (e.g. email when `name` is a display name). */
  description?: string | undefined;
  searchKeywords?: string[] | undefined;
}

function tagOptionSearchText(option: TagOption) {
  return [
    option.name,
    option.optionLabel,
    option.description,
    ...(option.searchKeywords ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFC")
    .toLowerCase();
}

interface TagMultiSelectProps {
  readonly options: TagOption[];
  readonly value?: string[] | undefined;
  readonly onValueChange: (value: string[]) => void;
  readonly placeholder?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly onCreateTag?:
    ((name: string) => Promise<TagOption | null>) | undefined;
  readonly searchPlaceholder?: string | undefined;
  readonly showColor?: boolean | undefined;
  /** Shown when search/filter yields no results. */
  readonly noTagsFoundLabel?: string | undefined;
  /** Shown when there are no tags yet and `onCreateTag` is set. */
  readonly noTagsYetLabel?: string | undefined;
  readonly noTagsYetHint?: string | undefined;
  /** Label for the empty-state row that focuses the search field. */
  readonly createTagLabel?: string | undefined;
  readonly creatingLabel?: string | undefined;
  readonly createTagWithNameLabel?: ((name: string) => string) | undefined;
  /** Notified when an inline create starts/finishes (disable Save meanwhile). */
  readonly onCreatingChange?: ((creating: boolean) => void) | undefined;
}

export function TagMultiSelect({
  options,
  value = EMPTY_TAG_VALUE,
  onValueChange,
  placeholder = "Select tags...",
  disabled = false,
  onCreateTag,
  searchPlaceholder = "Search or add tags...",
  showColor = true,
  noTagsFoundLabel = "No tags found.",
  noTagsYetLabel = "No tags yet.",
  noTagsYetHint = "Type a name above or choose Create tag.",
  createTagLabel = "Create tag",
  creatingLabel = "Creating...",
  createTagWithNameLabel = (name) => `Create "${name}"`,
  onCreatingChange,
}: TagMultiSelectProps) {
  const [search, setSearch] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  useEffect(() => {
    onCreatingChange?.(isCreating);
  }, [isCreating, onCreatingChange]);
  const commandSurfaceRef = useRef<HTMLDivElement>(null);
  // A create resolving after unmount must not write into a later session.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const focusSearchInput = useCallback(() => {
    commandSurfaceRef.current
      ?.querySelector<HTMLInputElement>('[data-slot="command-input"]')
      ?.focus();
  }, []);

  const valueSet = useMemo(() => new Set(value), [value]);

  const selectedOptions = options.filter((option) => valueSet.has(option.id));

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    const searchLower = search.normalize("NFC").toLowerCase();
    return options.filter((option) =>
      tagOptionSearchText(option).includes(searchLower),
    );
  }, [options, search]);

  const searchMatchesExisting = useMemo(() => {
    if (!search.trim()) return false;
    const searchLower = search.trim().normalize("NFC").toLowerCase();
    return options.some(
      (option) => option.name.normalize("NFC").toLowerCase() === searchLower,
    );
  }, [options, search]);

  const optionsById = useMemo(
    () => new Map(options.map((option) => [option.id, option])),
    [options],
  );

  const shouldShowCreate = useMemo(() => {
    if (!onCreateTag || !search.trim()) return false;
    const searchLower = search.trim().normalize("NFC").toLowerCase();
    return (
      !searchMatchesExisting &&
      !value.some((id) => {
        const option = optionsById.get(id);
        return option?.name.normalize("NFC").toLowerCase() === searchLower;
      })
    );
  }, [onCreateTag, search, searchMatchesExisting, value, optionsById]);

  const showEmptyCreateAction = Boolean(
    onCreateTag && options.length === 0 && !search.trim(),
  );

  const emptyMessage = useMemo(() => {
    if (onCreateTag && options.length === 0) {
      return noTagsYetHint
        ? `${noTagsYetLabel} ${noTagsYetHint}`
        : noTagsYetLabel;
    }
    return noTagsFoundLabel;
  }, [
    onCreateTag,
    options.length,
    noTagsFoundLabel,
    noTagsYetHint,
    noTagsYetLabel,
  ]);

  const handleCreateTag = async () => {
    if (!onCreateTag || !search.trim() || isCreating) return;

    setIsCreating(true);
    try {
      const newTag = await onCreateTag(search.trim());
      if (newTag && aliveRef.current) {
        onValueChange([...valueRef.current, newTag.id]);
        setSearch("");
      }
    } catch (error) {
      console.error("Failed to create tag:", error);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Faceted
      value={value}
      onValueChange={(newValue) => {
        onValueChange(Array.isArray(newValue) ? newValue : []);
      }}
      multiple
    >
      <FacetedTrigger asChild>
        <Button
          variant="outline"
          className="h-auto min-h-8 w-full"
          innerClassName="w-full justify-start px-2.5 py-1.5 whitespace-normal"
          disabled={disabled}
          text={
            selectedOptions.length === 0 ? (
              <span className="text-muted-foreground">{placeholder}</span>
            ) : (
              <div className="flex w-full flex-wrap gap-1.5">
                {selectedOptions.map((option) => (
                  <TagBadge
                    key={option.id}
                    id={option.id}
                    name={option.name}
                    color={option.color ?? null}
                    showColor={showColor}
                    size="md"
                  />
                ))}
              </div>
            )
          }
        />
      </FacetedTrigger>
      <FacetedContent
        className="w-full"
        aria-label={searchPlaceholder}
        shouldFilter={false}
      >
        <div ref={commandSurfaceRef}>
          <FacetedInput
            placeholder={searchPlaceholder}
            value={search}
            onValueChange={setSearch}
            aria-label={searchPlaceholder}
          />
          <FacetedList>
            {filteredOptions.length === 0 &&
              !shouldShowCreate &&
              !showEmptyCreateAction && (
                <FacetedEmpty>{emptyMessage}</FacetedEmpty>
              )}
            <FacetedGroup aria-label="Tags">
              {showEmptyCreateAction && (
                <FacetedItem
                  value="__create-tag__"
                  keywords={[createTagLabel]}
                  onSelect={focusSearchInput}
                  className="text-primary"
                >
                  <div className="flex items-center gap-2">
                    <div className="border-primary flex size-4 items-center justify-center rounded-sm border opacity-50">
                      <Plus className="size-3" aria-hidden="true" />
                    </div>
                    <span>{createTagLabel}</span>
                  </div>
                </FacetedItem>
              )}
              {filteredOptions.map((option) => (
                <FacetedItem
                  key={option.id}
                  value={option.id}
                  keywords={[option.name, ...(option.searchKeywords ?? [])]}
                >
                  <div className="flex items-center gap-2">
                    {showColor ? (
                      <TagBadge
                        id={option.id}
                        name={option.name}
                        color={option.color ?? null}
                        size="md"
                      />
                    ) : (
                      <TagOptionListLabel option={option} />
                    )}
                  </div>
                </FacetedItem>
              ))}
              {shouldShowCreate && (
                <FacetedItem
                  value={`create-${search.trim()}`}
                  keywords={[search.trim()]}
                  onSelect={handleCreateTag}
                  disabled={isCreating}
                  className="text-primary"
                >
                  <div className="flex items-center gap-2">
                    <div className="border-primary flex size-4 items-center justify-center rounded-sm border opacity-50">
                      <Plus className="size-3" aria-hidden="true" />
                    </div>
                    <span>
                      {isCreating
                        ? creatingLabel
                        : createTagWithNameLabel(search.trim())}
                    </span>
                  </div>
                </FacetedItem>
              )}
            </FacetedGroup>
          </FacetedList>
        </div>
      </FacetedContent>
    </Faceted>
  );
}
