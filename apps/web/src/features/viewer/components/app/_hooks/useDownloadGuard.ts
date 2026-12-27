"use client";

import { useCallback, useRef, useState } from "react";

const DEFAULT_KEY = "__default__";

export function useDownloadGuard() {
  const [downloadingKeys, setDownloadingKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const keysRef = useRef<Set<string>>(new Set());

  const guardDownload = useCallback(
    async (task: () => Promise<void>, key?: string) => {
      const downloadKey = key ?? DEFAULT_KEY;
      if (keysRef.current.has(downloadKey)) return;

      keysRef.current.add(downloadKey);
      setDownloadingKeys(new Set(keysRef.current));

      try {
        await task();
      } finally {
        keysRef.current.delete(downloadKey);
        setDownloadingKeys(new Set(keysRef.current));
      }
    },
    [],
  );

  const isDownloading = useCallback(
    (key?: string) => {
      if (key === undefined) return downloadingKeys.size > 0;
      return downloadingKeys.has(key);
    },
    [downloadingKeys],
  );

  return { isDownloading, guardDownload };
}
