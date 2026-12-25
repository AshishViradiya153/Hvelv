"use client";

import * as React from "react";

import { ArrowLeft, ArrowRight, Search } from "@hvelv/ui/components/icons";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

function MatchCounter({
  matchIndex,
  total,
  isSearching,
  onGoToIndex,
}: {
  matchIndex: number;
  total: number;
  isSearching: boolean;
  onGoToIndex: (index: number) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [value, setValue] = React.useState("1");
  const isEditingRef = React.useRef(false);

  React.useEffect(() => {
    if (isEditingRef.current) return;
    setValue(total === 0 ? "" : String(Math.min(total, matchIndex + 1)));
  }, [matchIndex, total]);

  const commit = React.useCallback(() => {
    if (total === 0) {
      setValue("");
      return;
    }

    const trimmed = value.trim();
    if (!trimmed) {
      setValue(String(matchIndex + 1));
      return;
    }

    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed)) {
      setValue(String(matchIndex + 1));
      return;
    }

    const oneBased = Math.min(total, Math.max(1, parsed));
    setValue(String(oneBased));
    onGoToIndex(oneBased - 1);
  }, [matchIndex, onGoToIndex, total, value]);

  return (
    <div className="flex items-center gap-1.5">
      <Input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        aria-label="Result number"
        disabled={isSearching || total === 0}
        value={value}
        onFocus={(event) => {
          isEditingRef.current = true;
          event.currentTarget.select();
        }}
        onBlur={() => {
          isEditingRef.current = false;
          commit();
        }}
        onChange={(event) => {
          setValue(event.target.value.replace(/\D/g, ""));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            inputRef.current?.blur();
            return;
          }

          if (event.key === "Escape") {
            isEditingRef.current = false;
            setValue(String(matchIndex + 1));
            inputRef.current?.blur();
          }
        }}
        className={cn(
          "h-7 w-[3.25rem] px-1.5 text-center text-xs tabular-nums",
          "text-primary font-medium",
        )}
      />
      <span className="text-muted-foreground text-xs tabular-nums">{`/ ${total}`}</span>
    </div>
  );
}

export function SheetSearchPopover({
  open,
  onOpenChange,
  disabled = false,
  placeholder,
  triggerLabel,
  draft,
  onDraftChange,
  query,
  isSearching = false,
  total = 0,
  matchIndex = 0,
  matchLabel,
  onSearch,
  onClear,
  onNext,
  onPrev,
  onGoToIndex,
  triggerClassName,
  pinOpen = false,
  truncated = false,
}: {
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  placeholder?: string | undefined;
  triggerLabel?: string | undefined;
  draft: string;
  onDraftChange: (value: string) => void;
  query: string;
  isSearching?: boolean | undefined;
  total?: number | undefined;
  matchIndex?: number | undefined;
  matchLabel?: string | undefined;
  onSearch: () => void;
  onClear: () => void;
  onNext: () => void;
  onPrev: () => void;
  onGoToIndex: (index: number) => void;
  triggerClassName?: string | undefined;
  pinOpen?: boolean | undefined;
  truncated?: boolean | undefined;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const resolvedTriggerLabel = triggerLabel ?? "Search";
  const resolvedPlaceholder = placeholder ?? "Search";
  const hasQuery = Boolean(query.trim());
  const status = isSearching
    ? "Searching"
    : !hasQuery
      ? "No search"
      : "No results";

  React.useEffect(() => {
    if (!open) return;

    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const blockOutsideClose = React.useCallback(
    (event: Event) => {
      if (!pinOpen) return;

      const target = event.target;
      if (!(target instanceof Element)) return;

      if (
        target.closest('[data-slot="csv-viewer"], [data-slot="xlsx-viewer"]')
      ) {
        event.preventDefault();
      }
    },
    [pinOpen],
  );

  return (
    <Popover
      {...(open !== undefined ? { open } : {})}
      {...(onOpenChange !== undefined ? { onOpenChange } : {})}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={triggerClassName}
          aria-label={resolvedTriggerLabel}
          tooltip={resolvedTriggerLabel}
          disabled={disabled}
          icon={<Search className="size-4" />}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-72"
        aria-label="Search text"
        onInteractOutside={blockOutsideClose}
        onPointerDownOutside={blockOutsideClose}
        onFocusOutside={blockOutsideClose}
      >
        <div className="space-y-3">
          <Input
            ref={inputRef}
            placeholder={resolvedPlaceholder}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;

              event.preventDefault();
              if (event.shiftKey && total > 0) {
                onPrev();
              } else if (total > 0 && draft === query) {
                onNext();
              } else {
                onSearch();
              }
            }}
          />
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {total > 0 ? (
                <MatchCounter
                  matchIndex={matchIndex}
                  total={total}
                  isSearching={isSearching}
                  onGoToIndex={onGoToIndex}
                />
              ) : (
                <div className="text-muted-foreground text-xs" role="status">
                  {status}
                </div>
              )}
              {truncated ? (
                <div className="text-muted-foreground mt-1 text-xs">
                  {`Showing the first ${total} matches`}
                </div>
              ) : null}
              {matchLabel ? (
                <div className="text-muted-foreground mt-1 truncate text-xs">
                  {matchLabel}
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Previous result"
                disabled={isSearching || total === 0}
                onClick={onPrev}
                icon={<ArrowLeft className="size-4" />}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Next result"
                disabled={isSearching || total === 0}
                onClick={onNext}
                icon={<ArrowRight className="size-4" />}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              text="Clear"
              onClick={onClear}
            />
            <Button
              type="button"
              size="sm"
              text="Search"
              loading={isSearching}
              disabled={isSearching}
              onClick={onSearch}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
