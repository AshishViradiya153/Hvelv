"use client";

import { createContext, useContext, useState } from "react";
import { useStore } from "zustand";

import {
  createMediaStore,
  type TypeMediaStore,
} from "../internal/createMediaStore";

type MediaProviderContext = ReturnType<typeof createMediaStore>;

const MediaProviderContext = createContext<MediaProviderContext | null>(null);

export function MediaProvider({ children }: React.PropsWithChildren) {
  const [store] = useState(() => createMediaStore());

  return (
    <MediaProviderContext.Provider value={store}>
      {children}
    </MediaProviderContext.Provider>
  );
}

function useMediaStoreWithContext<T>(
  selector: (state: TypeMediaStore) => T,
): T {
  const storeFromCtx = useContext(MediaProviderContext);

  if (!storeFromCtx) {
    throw new Error("Missing MediaProvider in root");
  }

  return useStore(storeFromCtx, selector);
}

export function useGetStore() {
  const storeFromCtx = useContext(MediaProviderContext);

  if (!storeFromCtx) {
    throw new Error("Missing MediaProvider in root");
  }

  return storeFromCtx;
}

export const useMediaStore = useMediaStoreWithContext;
