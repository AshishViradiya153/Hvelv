"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";

/** Open folder id from `.../folders/[folderId]`. Single source for folder-aware components. */
export function useOpenFolderId(): string | null {
  const params = useParams();
  const pathSegment = params["folderId"];

  return useMemo(() => {
    const raw = Array.isArray(pathSegment) ? pathSegment[0] : pathSegment;
    if (typeof raw === "string" && raw.trim()) return raw.trim();
    return null;
  }, [pathSegment]);
}
