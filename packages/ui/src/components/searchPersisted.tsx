"use client";

import { useEffect, useState } from "react";

import { SearchBox } from "./searchBox";

type SearchPersistedProps = {
  readonly urlParam?: string | undefined;
  readonly debounceTimeoutMs?: number | undefined;
  readonly placeholder?: string | undefined;
  readonly loading?: boolean | undefined;
  readonly showClearButton?: boolean | undefined;
  readonly inputClassName?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly onChangeDebounced?: ((value: string) => void) | undefined;
  // Overrides for router-aware URL state (defaults use window.location).
  readonly getSearchParam?: ((param: string) => string | null) | undefined;
  readonly setSearchParam?:
    ((param: string, value: string | null) => void) | undefined;
};

function defaultGetSearchParam(param: string) {
  if (typeof window === "undefined") return null;
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get(param);
}

function defaultSetSearchParam(param: string, value: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (value === null || value === "") {
    url.searchParams.delete(param);
    url.searchParams.delete("page");
  } else {
    url.searchParams.set(param, value);
    url.searchParams.delete("page");
  }
  window.history.replaceState({}, "", url.toString());
}

export function SearchPersisted({
  urlParam = "search",
  debounceTimeoutMs = 500,
  placeholder = "Search...",
  loading = false,
  showClearButton = true,
  inputClassName,
  disabled = false,
  onChangeDebounced,
  getSearchParam,
  setSearchParam,
  ...props
}: SearchPersistedProps) {
  const getParam = getSearchParam || defaultGetSearchParam;
  const setParam = setSearchParam || defaultSetSearchParam;

  const [value, setValue] = useState(() => getParam(urlParam) ?? "");
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const currentParam = getParam(urlParam) ?? "";
    if (currentParam !== debouncedValue) {
      setParam(urlParam, debouncedValue);
    }
  }, [debouncedValue, urlParam, getParam, setParam]);

  const [prevSearchParam, setPrevSearchParam] = useState(
    () => getParam(urlParam) ?? "",
  );
  const currentSearchParam = getParam(urlParam) ?? "";
  if (currentSearchParam !== prevSearchParam) {
    setPrevSearchParam(currentSearchParam);
    if (currentSearchParam !== value && value === debouncedValue) {
      setValue(currentSearchParam);
    }
  }

  const handleChangeDebounced = (newValue: string) => {
    setDebouncedValue(newValue);
    onChangeDebounced?.(newValue);
  };

  return (
    <SearchBox
      value={value}
      onChange={setValue}
      onChangeDebounced={handleChangeDebounced}
      debounceTimeoutMs={debounceTimeoutMs}
      placeholder={placeholder}
      loading={loading}
      showClearButton={showClearButton}
      inputClassName={inputClassName}
      disabled={disabled}
      {...props}
    />
  );
}
