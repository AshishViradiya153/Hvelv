import * as React from "react";

export function useCappedDevicePixelRatio(limit: number) {
  return React.useSyncExternalStore(
    () => () => {},
    () => Math.min(limit, window.devicePixelRatio || 1),
    () => 1,
  );
}
