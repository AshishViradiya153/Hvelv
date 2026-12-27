"use client";

import * as React from "react";

/** False under dashboard Suspense chrome until org/rooms seeds exist. */
export const SeedReadyContext = React.createContext(true);

export const SeedReadySetterContext = React.createContext<
  React.Dispatch<React.SetStateAction<boolean>>
>(() => {});

export function useSeedReady(): boolean {
  return React.useContext(SeedReadyContext);
}

export function useSetSeedReady() {
  return React.useContext(SeedReadySetterContext);
}
