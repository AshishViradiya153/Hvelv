"use client";

import { useCallback } from "react";
import { useQueryState } from "nuqs";

import {
  flushNuqsUpdates,
  linkTableTextFilterParser,
  listPageParser,
  type NuqsUpdate,
} from "@/features/content";

export type VisitViewer = {
  viewer?: string | undefined;
  isActive: boolean;
  clear: () => void;
};

export function useVisitViewer(
  viewerKey: string,
  pageKey?: string,
): VisitViewer {
  const [raw, setRaw] = useQueryState(viewerKey, linkTableTextFilterParser);
  const [, setPage] = useQueryState(pageKey ?? "__visitVwPage", listPageParser);

  const viewer = raw?.trim() || undefined;

  const clear = useCallback(() => {
    const updates: NuqsUpdate[] = [setRaw(null)];
    if (pageKey) updates.push(setPage(1));
    flushNuqsUpdates(...updates);
  }, [pageKey, setPage, setRaw]);

  return {
    viewer,
    isActive: Boolean(viewer),
    clear,
  };
}
