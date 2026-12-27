"use client";

import { useQueryState } from "nuqs";

import { useVisitViewer } from "@/features/analytics/hooks/visits/useVisitViewer";
import { getListPerPageParser, listPageParser } from "@/features/content";

type Keys = {
  page: string;
  perPage: string;
  viewer: string;
  defaultPerPage?: number | undefined;
};

export function useVisitParams(keys: Keys) {
  const [page, setPage] = useQueryState(keys.page, listPageParser);
  const [perPage] = useQueryState(
    keys.perPage,
    getListPerPageParser(keys.defaultPerPage ?? 10),
  );
  const {
    viewer,
    isActive: viewerActive,
    clear: clearViewer,
  } = useVisitViewer(keys.viewer, keys.page);

  return { page, setPage, perPage, viewer, viewerActive, clearViewer };
}
