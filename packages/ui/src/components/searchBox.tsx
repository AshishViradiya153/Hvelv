"use client";

import { useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { useDebouncedCallback } from "use-debounce";

import { Search, X } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { hasOpenModalLayer } from "../hooks/useKeyboardShortcut";
import { Kbd } from "./kbd";
import { Spinner } from "./spinner";

let lastFocusedSearchInput: HTMLInputElement | null = null;

type SearchBoxProps = {
  readonly ref?: React.Ref<HTMLInputElement> | undefined;
  readonly value: string;
  readonly loading?: boolean | undefined;
  readonly showClearButton?: boolean | undefined;
  readonly showKbdShortcut?: boolean | undefined;
  readonly onChange: (value: string) => void;
  readonly onChangeDebounced?: ((value: string) => void) | undefined;
  readonly debounceTimeoutMs?: number | undefined;
  readonly inputClassName?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly disabled?: boolean | undefined;
};

export function SearchBox({
  value,
  loading,
  showClearButton = true,
  showKbdShortcut = true,
  onChange,
  onChangeDebounced,
  debounceTimeoutMs = 500,
  inputClassName,
  placeholder = "Search...",
  disabled = false,
  ref,
}: SearchBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => {
    const input = inputRef.current;
    if (!input) {
      throw new Error("SearchBox input is not mounted");
    }
    return input;
  });

  const debounced = useDebouncedCallback(
    (value: string) => onChangeDebounced?.(value),
    debounceTimeoutMs,
  );

  const onKeyDown = useCallback((e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const inEditable = target.closest(
      'input, textarea, [contenteditable="true"], [role="textbox"]',
    );
    if (
      (e.key === "/" || (e.key === "k" && (e.metaKey || e.ctrlKey))) &&
      !inEditable &&
      !hasOpenModalLayer()
    ) {
      e.preventDefault();
      const last = lastFocusedSearchInput;
      const shared =
        last?.isConnected === true && !last.disabled ? last : inputRef.current;
      shared?.focus();
    } else if (e.key === "Escape") {
      inputRef.current?.blur();
    }
  }, []);

  useEffect(() => {
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onKeyDown]);

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
        {loading && value.length > 0 ? (
          <Spinner className="text-muted-foreground h-4 w-4" />
        ) : (
          <Search className="text-muted-foreground h-4 w-4" />
        )}
      </div>
      <input
        ref={inputRef}
        type="text"
        className={cn(
          "file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-input/30 border-input flex h-9 w-full min-w-0 rounded-md border bg-transparent py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
          "focus-visible:border-ring focus-visible:ring-ring/80 focus-visible:ring-[1px]",
          "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
          showKbdShortcut && !showClearButton && value.length === 0
            ? "pr-20 pl-10"
            : "pr-10 pl-10",
          inputClassName,
        )}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          debounced(e.target.value);
        }}
        disabled={disabled}
        autoCapitalize="none"
        onFocus={() => {
          lastFocusedSearchInput = inputRef.current;
        }}
      />
      {showKbdShortcut && value.length === 0 && (
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
          <Kbd>⌘K</Kbd>
        </div>
      )}
      {showClearButton && value.length > 0 && (
        <button
          onClick={() => {
            debounced.cancel();
            onChange("");
            onChangeDebounced?.("");
          }}
          className="pointer-events-auto absolute inset-y-0 right-0 flex items-center pr-3"
          type="button"
          aria-label="Clear search"
        >
          <X className="text-muted-foreground hover:text-foreground h-4 w-4" />
        </button>
      )}
    </div>
  );
}

SearchBox.displayName = "SearchBox";
