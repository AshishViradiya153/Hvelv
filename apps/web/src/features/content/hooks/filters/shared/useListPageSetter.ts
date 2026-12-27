"use client";

import { useCallback } from "react";
import { useQueryState } from "nuqs";

import {
  getDateFilterPageKey,
  listPageParser,
  type NuqsUpdate,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import { QUERY_KEYS, type QueryTarget } from "@/lib/constants/tableQueryKeys";

export type ListPageSetter = (page: number) => NuqsUpdate;

const LIST_PAGE_QUERY_KEYS = {
  folders: QUERY_KEYS.folders.page,
  documents: QUERY_KEYS.documents.page,
  documentVisits: QUERY_KEYS.documentVisits.page,
  viewers: QUERY_KEYS.viewers.page,
  content: QUERY_KEYS.content.page,
} as const satisfies Record<string, string>;

export function useListPageSetter(target: QueryTarget): ListPageSetter {
  const [, setFoldersPage] = useQueryState(
    LIST_PAGE_QUERY_KEYS.folders,
    listPageParser,
  );
  const [, setDocumentsPage] = useQueryState(
    LIST_PAGE_QUERY_KEYS.documents,
    listPageParser,
  );
  const [, setVisitsPage] = useQueryState(
    LIST_PAGE_QUERY_KEYS.documentVisits,
    listPageParser,
  );
  const [, setViewersPage] = useQueryState(
    LIST_PAGE_QUERY_KEYS.viewers,
    listPageParser,
  );
  const [, setContentPage] = useQueryState(
    LIST_PAGE_QUERY_KEYS.content,
    listPageParser,
  );

  return useCallback(
    (page: number): NuqsUpdate => {
      const pageKey = getDateFilterPageKey(target);
      switch (pageKey) {
        case LIST_PAGE_QUERY_KEYS.folders:
          return setFoldersPage(page);
        case LIST_PAGE_QUERY_KEYS.documents:
          return setDocumentsPage(page);
        case LIST_PAGE_QUERY_KEYS.documentVisits:
          return setVisitsPage(page);
        case LIST_PAGE_QUERY_KEYS.viewers:
          return setViewersPage(page);
        case LIST_PAGE_QUERY_KEYS.content:
          return setContentPage(page);
        case undefined:
        default:
          return Promise.resolve(new URLSearchParams());
      }
    },
    [
      target,
      setContentPage,
      setDocumentsPage,
      setFoldersPage,
      setVisitsPage,
      setViewersPage,
    ],
  );
}
