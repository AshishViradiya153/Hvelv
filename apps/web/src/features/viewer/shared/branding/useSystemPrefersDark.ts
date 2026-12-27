"use client";

import * as React from "react";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function canMatchMedia(): boolean {
  return (
    typeof window !== "undefined" && typeof window.matchMedia === "function"
  );
}

function getSystemIsDark(): boolean {
  if (!canMatchMedia()) return false;
  return window.matchMedia(DARK_QUERY).matches;
}

export function useSystemPrefersDark(): boolean {
  const subscribe = React.useCallback((onChange: () => void) => {
    if (!canMatchMedia()) return () => {};
    const mq = window.matchMedia(DARK_QUERY);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return React.useSyncExternalStore(subscribe, getSystemIsDark, () => false);
}
