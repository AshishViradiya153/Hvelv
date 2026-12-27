"use client";

import { useLayoutEffect } from "react";

import { useSetSeedReady } from "./SeedReadyContext";

/** Mounted inside the streamed seed boundary; flips the shell to seeded. */
export function SeedReadyBridge() {
  const setReady = useSetSeedReady();

  useLayoutEffect(() => {
    setReady(true);
  }, [setReady]);

  return null;
}
