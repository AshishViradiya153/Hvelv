"use client";

import { useCallback, useState } from "react";

export function useReady(key: string) {
  const [ready, setReady] = useState(false);

  const [prevKey, setPrevKey] = useState(key);
  if (key !== prevKey) {
    setPrevKey(key);
    setReady(false);
  }

  const onReady = useCallback(() => setReady(true), []);

  return { ready, onReady };
}
