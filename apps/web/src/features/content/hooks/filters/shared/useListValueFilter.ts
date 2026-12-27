"use client";

import { useCallback } from "react";
import { useQueryState } from "nuqs";

import { useListPageSetter } from "@/features/content/hooks/filters/shared/useListPageSetter";
import {
  contentFilterStringParser,
  flushNuqsUpdates,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import type { QueryTarget } from "@/lib/constants/tableQueryKeys";

export type ListValueFilter = {
  value?: string | undefined;
  isActive: boolean;
  set: (next: string | null) => void;
  clear: () => void;
};

export function useListValueFilter(
  key: string,
  listPageTarget: QueryTarget,
): ListValueFilter {
  const [value, setValue] = useQueryState(key, contentFilterStringParser);
  const setListPage = useListPageSetter(listPageTarget);

  const set = useCallback(
    (next: string | null) => {
      flushNuqsUpdates(setValue(next), setListPage(1));
    },
    [setListPage, setValue],
  );

  const clear = useCallback(() => set(null), [set]);

  return { value: value ?? undefined, isActive: Boolean(value), set, clear };
}
