"use client";

import { useMemo } from "react";
import { useQueryStates } from "nuqs";

import {
  DEFAULT_LIBRARY_LIST_SORT,
  DEFAULT_ROOM_LIST_SORT,
  type ListSortScope,
} from "@/features/content/shared/tables/params/listSort.ts";
import {
  contentFilterArrayParser,
  contentFilterStringParser,
  contentPerPageParser,
  getTableSortParser,
  listPageParser,
  listPerPageParser,
  NUQS_OPTIONS,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import type { ListOptions } from "@/features/content/shared/tables/params/tableParams.ts";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import {
  sortingToApiParam,
  type ColumnSortParam,
} from "@/lib/parsers/columnSortParam";

// Free-text search boxes: throttle so each keystroke doesn't mint a fetch +
// cache entry (and a history entry) downstream.
const throttledNameParser = contentFilterStringParser.withOptions({
  ...NUQS_OPTIONS,
  limitUrlUpdates: { method: "throttle", timeMs: 400 },
});
const libraryDefaultSort: ColumnSortParam = [...DEFAULT_LIBRARY_LIST_SORT];
const roomDefaultSort: ColumnSortParam = [...DEFAULT_ROOM_LIST_SORT];
const folderSortParser = getTableSortParser(libraryDefaultSort);
const documentSortParser = getTableSortParser(libraryDefaultSort);

export function useListParams(options?: {
  listScope?: ListSortScope | undefined;
}): ListOptions {
  const listScope = options?.listScope ?? "library";
  const defaultContentSort =
    listScope === "dataroom" ? roomDefaultSort : libraryDefaultSort;
  const contentSortParser = getTableSortParser(defaultContentSort);
  const f = QUERY_KEYS.folders;
  const d = QUERY_KEYS.documents;
  const c = QUERY_KEYS.content;

  const [state] = useQueryStates(
    {
      [c.page]: listPageParser,
      [c.perPage]: contentPerPageParser,
      [c.sort]: contentSortParser,
      [c.name]: throttledNameParser,
      [c.createdFrom]: contentFilterStringParser,
      [c.createdTo]: contentFilterStringParser,
      [f.page]: listPageParser,
      [f.perPage]: listPerPageParser,
      [f.sort]: folderSortParser,
      [f.name]: throttledNameParser,
      [f.createdFrom]: contentFilterStringParser,
      [f.createdTo]: contentFilterStringParser,
      [d.page]: listPageParser,
      [d.perPage]: listPerPageParser,
      [d.sort]: documentSortParser,
      [d.name]: throttledNameParser,
      [d.createdFrom]: contentFilterStringParser,
      [d.createdTo]: contentFilterStringParser,
      [d.user]: contentFilterStringParser,
      [d.dataroom]: contentFilterStringParser,
      [d.uploadedBy]: contentFilterStringParser,
      [d.types]: contentFilterArrayParser,
      [d.viewStatus]: contentFilterStringParser,
      [d.linkStatus]: contentFilterStringParser,
      [d.agreement]: contentFilterStringParser,
      [d.library]: contentFilterStringParser,
    },
    NUQS_OPTIONS,
  );

  return useMemo(
    () => ({
      contentPage: state[c.page],
      contentPerPage: state[c.perPage],
      contentSort: sortingToApiParam(state[c.sort], defaultContentSort),
      contentName: state[c.name] ?? undefined,
      cCf: state[c.createdFrom] ?? undefined,
      cCt: state[c.createdTo] ?? undefined,
      foldersPage: state[f.page],
      foldersPerPage: state[f.perPage],
      foldersSort: sortingToApiParam(state[f.sort], libraryDefaultSort),
      foldersName: state[f.name] ?? undefined,
      fCf: state[f.createdFrom] ?? undefined,
      fCt: state[f.createdTo] ?? undefined,
      documentsPage: state[d.page],
      documentsPerPage: state[d.perPage],
      documentsSort: sortingToApiParam(state[d.sort], libraryDefaultSort),
      documentsName: state[d.name] ?? undefined,
      dCf: state[d.createdFrom] ?? undefined,
      dCt: state[d.createdTo] ?? undefined,
      documentsUser: state[d.user] ?? undefined,
      documentsDataRoom: state[d.dataroom] ?? undefined,
      documentsUploadedBy: state[d.uploadedBy] ?? undefined,
      documentsTypes: state[d.types] ?? undefined,
      documentsViewStatus: state[d.viewStatus] ?? undefined,
      documentsLinkStatus: state[d.linkStatus] ?? undefined,
      documentsAgreement: state[d.agreement] ?? undefined,
      documentsLibrary: state[d.library] ?? undefined,
    }),
    [state, f, d, c, defaultContentSort],
  );
}
