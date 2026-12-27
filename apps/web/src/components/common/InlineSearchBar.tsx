"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { useDebouncedCallback } from "use-debounce";

import { keyboardKey } from "@hvelv/shared/lib/keyboard";
import { Button } from "@hvelv/ui/components/button";
import {
  ChevronDown,
  ChevronUp,
  Command,
  Search,
  X,
} from "@hvelv/ui/components/icons";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@hvelv/ui/components/inputGroup";
import { Spinner } from "@hvelv/ui/components/spinner";
import { cn } from "@hvelv/ui/lib/utils";

import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH } from "@/lib/pdf/searchTypes";

interface InlineSearchBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  onSearch: (query: string) => void;
  isSearching?: boolean | undefined;
  totalMatches?: number | undefined;
  currentMatchIndex?: number | undefined;
  onNextMatch?: (() => void) | undefined;
  onPreviousMatch?: (() => void) | undefined;
  onClose?: (() => void) | undefined;
  onOpenCommandSearch?: (() => void) | undefined;
  className?: string | undefined;
  forceExpanded?: boolean | undefined;
  onExpandedChange?: ((expanded: boolean) => void) | undefined;
  /** Collapses to a 44px circular button inside the mobile nav dock. */
  dock?: boolean | undefined;
}

// 44px dock touch target.
const dockSearchControlClass = "pointer-events-auto h-11 w-11 rounded-full";

export function InlineSearchBar({
  query,
  onQueryChange,
  onSearch,
  isSearching = false,
  totalMatches = 0,
  currentMatchIndex = 0,
  onNextMatch,
  onPreviousMatch,
  onClose,
  onOpenCommandSearch,
  className,
  forceExpanded = false,
  onExpandedChange,
  dock = false,
}: InlineSearchBarProps) {
  const { t } = useLingui();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [isExpanded, setIsExpanded] = React.useState(false);
  const effectiveExpanded = forceExpanded || isExpanded;

  const onQueryChangeRef = React.useRef(onQueryChange);
  React.useEffect(() => {
    onQueryChangeRef.current = onQueryChange;
  }, [onQueryChange]);

  const onExpandedChangeRef = React.useRef(onExpandedChange);
  React.useEffect(() => {
    onExpandedChangeRef.current = onExpandedChange;
  }, [onExpandedChange]);

  // Mobile nav yields dock space while expanded.
  React.useEffect(() => {
    onExpandedChangeRef.current?.(effectiveExpanded);
  }, [effectiveExpanded]);

  React.useEffect(() => {
    if (effectiveExpanded && inputRef.current) {
      inputRef.current.focus();
    }
  }, [effectiveExpanded]);

  const handleKeyDown = React.useEffectEvent((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "f") {
      e.preventDefault();
      setIsExpanded((prev) => !prev);
    }

    if (e.key === "Escape" && effectiveExpanded) {
      e.preventDefault();
      setIsExpanded(false);
      onQueryChangeRef.current("");
      onClose?.();
    }

    if (
      e.key === "Enter" &&
      effectiveExpanded &&
      document.activeElement === inputRef.current
    ) {
      e.preventDefault();
      const trimmedQuery = query.trim();
      if (trimmedQuery.length >= MIN_QUERY_LENGTH) {
        onSearch(trimmedQuery);
      }
    }

    const isModifierPressed = e.metaKey || e.ctrlKey;
    if (
      isModifierPressed &&
      e.key === "g" &&
      effectiveExpanded &&
      !e.shiftKey
    ) {
      e.preventDefault();
      onNextMatch?.();
    }
    if (
      isModifierPressed &&
      keyboardKey(e) === "g" &&
      effectiveExpanded &&
      e.shiftKey
    ) {
      e.preventDefault();
      onPreviousMatch?.();
    }
  });

  React.useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const lastSearchQueryRef = React.useRef<string>("");
  const onSearchRef = React.useRef(onSearch);
  React.useEffect(() => {
    onSearchRef.current = onSearch;
  }, [onSearch]);
  const debounceGenerationRef = React.useRef(0);

  const debouncedSearch = useDebouncedCallback(
    (trimmedQuery: string, generation: number) => {
      if (debounceGenerationRef.current !== generation) return;
      lastSearchQueryRef.current = trimmedQuery;
      onSearchRef.current(trimmedQuery);
    },
    400,
  );

  React.useEffect(() => {
    const trimmedQuery = query.trim();

    if (trimmedQuery === lastSearchQueryRef.current) return;

    if (trimmedQuery.length >= MIN_QUERY_LENGTH) {
      const currentGeneration = debounceGenerationRef.current;
      debouncedSearch(trimmedQuery, currentGeneration);
    } else {
      debounceGenerationRef.current += 1; // invalidate pending debounce
      lastSearchQueryRef.current = "";
      onSearchRef.current("");
    }
  }, [query, debouncedSearch]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onQueryChange(e.target.value);
  };

  const trimmedQuery = query.trim();
  const meetsMinLength = trimmedQuery.length >= MIN_QUERY_LENGTH;
  const hasMatches = totalMatches > 0;
  const canNavigate = hasMatches && (onNextMatch || onPreviousMatch);

  const containerClass = React.useMemo(
    () =>
      cn(
        "flex items-center gap-1 text-foreground",
        !dock &&
          "rounded-xl border p-1 shadow-lg backdrop-blur-xl border-border/80 bg-background/95 dark:border-border/60 dark:bg-background/95",
        effectiveExpanded && "w-full min-w-0",
        className,
      ),
    [className, effectiveExpanded, dock],
  );

  if (!effectiveExpanded) {
    if (dock) {
      return (
        <div className="flex items-center gap-1.5">
          {onOpenCommandSearch ? (
            <Button
              variant="default"
              size="icon"
              onClick={onOpenCommandSearch}
              className={dockSearchControlClass}
              icon={<Search className="h-5 w-5" />}
              tooltip={t`Command Search (⌘K)`}
            />
          ) : (
            <Button
              variant="default"
              size="icon"
              onClick={() => setIsExpanded(true)}
              className={dockSearchControlClass}
              icon={<Search className="h-5 w-5" />}
              tooltip={t`Search (⌘F)`}
            />
          )}
        </div>
      );
    }

    return (
      <div className={containerClass}>
        {onOpenCommandSearch && (
          <Button
            variant="secondary"
            size="icon"
            onClick={onOpenCommandSearch}
            className="hidden h-8 w-8 sm:inline-flex"
            icon={<Command className="h-4 w-4" />}
            tooltip={t`Command Search (⌘K)`}
          />
        )}
        <Button
          variant="secondary"
          size="icon"
          onClick={() => setIsExpanded(true)}
          className="h-8 w-8"
          icon={<Search className="h-4 w-4" />}
          tooltip={t`Search (⌘F)`}
        />
      </div>
    );
  }

  return (
    <div className={containerClass}>
      <div className="relative flex min-w-0 flex-1 items-center gap-1">
        {onOpenCommandSearch && !dock && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onOpenCommandSearch}
            className="hidden h-8 w-8 shrink-0 sm:inline-flex"
            icon={<Command className="h-4 w-4" />}
            tooltip={t`Command Search (⌘K)`}
          />
        )}
        <InputGroup className={cn("min-w-0 flex-1", dock ? "h-9" : "h-8")}>
          <InputGroupAddon className="px-2">
            <Search className="h-4 w-4" />
          </InputGroupAddon>
          <InputGroupInput
            ref={inputRef}
            type="text"
            value={query}
            onChange={handleInputChange}
            placeholder={t`Search...`}
            maxLength={MAX_QUERY_LENGTH}
            className="h-full text-sm"
            disabled={isSearching}
          />
          {query ? (
            <InputGroupAddon align="inline-end" className="p-0 pr-1">
              <InputGroupButton
                variant="ghost"
                size="icon"
                onClick={() => {
                  onQueryChange("");
                  setIsExpanded(false);
                  onClose?.();
                }}
                className="h-6 w-6"
                aria-label={t`Clear search`}
                icon={<X className="h-3 w-3" />}
              />
            </InputGroupAddon>
          ) : null}
        </InputGroup>
      </div>

      {isSearching && query.trim() && (
        <div className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs">
          <Spinner className="h-3.5 w-3.5" aria-hidden />
        </div>
      )}

      {!isSearching && meetsMinLength && (
        <div className="text-muted-foreground shrink-0 text-xs tabular-nums">
          {hasMatches ? (
            <>
              {currentMatchIndex + 1} / {totalMatches}
            </>
          ) : (
            t`No matches`
          )}
        </div>
      )}

      {!isSearching && trimmedQuery && !meetsMinLength && (
        <div className="text-muted-foreground hidden shrink-0 text-xs sm:block">
          {t`Type ${MIN_QUERY_LENGTH}+ characters`}
        </div>
      )}

      {canNavigate && (
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={onPreviousMatch}
            disabled={currentMatchIndex === 0}
            className="h-7 w-7"
            icon={<ChevronUp className="h-3 w-3" />}
            tooltip={t`Previous match (Ctrl+Shift+G)`}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={onNextMatch}
            disabled={currentMatchIndex >= totalMatches - 1}
            className="h-7 w-7"
            icon={<ChevronDown className="h-3 w-3" />}
            tooltip={t`Next match (Ctrl+G)`}
          />
        </div>
      )}
    </div>
  );
}
