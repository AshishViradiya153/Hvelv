"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { safeDestr } from "destr";

import { setKeyData } from "@/lib/query/invalidation";

function readStoredValue<T>(key: string, initialValue: T): T {
  if (typeof window === "undefined") return initialValue;

  const item = window.localStorage.getItem(key);
  if (!item) return initialValue;

  try {
    return safeDestr<T>(item);
  } catch {
    return initialValue;
  }
}

export function useLocalStorageQuery<T>(key: string, initialValue: T) {
  const storageKey = `localStorage-${key}`;

  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- key template includes storage key
  const { data: storedValue = initialValue, error } = useQuery<T>({
    queryKey: [storageKey],
    queryFn: (): T => readStoredValue(key, initialValue),
    // Local snapshot, not server state: never refetch, never evict while
    // mounted; cross-tab updates arrive via the storage listener below.
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });

  const storedRef = useRef(storedValue);
  useEffect(() => {
    storedRef.current = storedValue;
  }, [storedValue]);

  const initialRef = useRef(initialValue);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== window.localStorage) {
        return;
      }
      if (event.key !== null && event.key !== key) return;
      void setKeyData(storageKey, readStoredValue(key, initialRef.current));
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [key, storageKey]);

  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (value) => {
      const valueToStore =
        value instanceof Function ? value(storedRef.current) : value;
      storedRef.current = valueToStore;

      if (typeof window !== "undefined") {
        window.localStorage.setItem(key, JSON.stringify(valueToStore));
      }

      void setKeyData(storageKey, valueToStore);
    },
    [key, storageKey],
  );

  return [
    storedValue,
    setValue,
    { isSuccess: !error, isLoading: false, isError: !!error, error },
  ] as const;
}
