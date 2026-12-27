"use client";

import { useEffect, useMemo, useRef } from "react";

import { createUppyInstance, type UppyInstanceOptions } from "./uppyFactory";

type Destroyable = { destroy: () => void };

type PendingDestroy<T extends Destroyable> = {
  instance: T;
  timer: ReturnType<typeof setTimeout>;
};

export type DestroyRef<T extends Destroyable> = {
  current: PendingDestroy<T> | null;
};

function cancelReplayDestroy<T extends Destroyable>(
  ref: DestroyRef<T>,
  instance: T,
  clearTimer: (timer: ReturnType<typeof setTimeout>) => void,
): void {
  const pending = ref.current;
  if (pending?.instance === instance) {
    clearTimer(pending.timer);
    ref.current = null;
  }
}

function scheduleDestroy<T extends Destroyable>(
  ref: DestroyRef<T>,
  instance: T,
  scheduleTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>,
): void {
  const timer = scheduleTimer(() => {
    instance.destroy();
    if (ref.current?.timer === timer) ref.current = null;
  }, 0);
  ref.current = { instance, timer };
}

export function useUppyInstance(
  options: UppyInstanceOptions = {},
  lifecycleKey = "",
) {
  const uppy = useMemo(
    () => createUppyInstance(options, lifecycleKey || undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- creation-time options only
    [lifecycleKey],
  );

  const destroyRef = useRef<DestroyRef<typeof uppy>["current"]>(null);

  useEffect(() => {
    cancelReplayDestroy(destroyRef, uppy, clearTimeout);
    return () => {
      // StrictMode replays cleanup; the next setup cancels this destroy.
      scheduleDestroy(destroyRef, uppy, setTimeout);
    };
  }, [uppy]);

  return uppy;
}
