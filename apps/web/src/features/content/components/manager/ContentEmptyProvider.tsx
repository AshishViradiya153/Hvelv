"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface ContentEmptyContextValue {
  isEmpty: boolean;
  setIsEmpty: (value: boolean) => void;
}

const ContentEmptyContext = createContext<ContentEmptyContextValue | null>(
  null,
);

/** Headers hide their action chrome when empty; the empty state carries it. */
export function ContentEmptyProvider({ children }: { children: ReactNode }) {
  const [isEmpty, setIsEmpty] = useState(false);
  const value = useMemo(() => ({ isEmpty, setIsEmpty }), [isEmpty]);

  return (
    <ContentEmptyContext.Provider value={value}>
      {children}
    </ContentEmptyContext.Provider>
  );
}

export function useContentEmpty() {
  return useContext(ContentEmptyContext)?.isEmpty ?? false;
}

export function useSetContentEmpty() {
  return useContext(ContentEmptyContext)?.setIsEmpty;
}
