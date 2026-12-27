"use client";

import { useCallback, useMemo } from "react";
import { useQueryState } from "nuqs";

import { useListPageSetter } from "@/features/content/hooks/filters/shared/useListPageSetter";
import {
  contentFilterArrayParser,
  flushNuqsUpdates,
} from "@/features/content/shared/tables/params/tableNuqs.ts";

type DocumentValuesFilter = {
  values: string[];
  isActive: boolean;
  toggle: (value: string) => void;
  set: (next: string[]) => void;
  clear: () => void;
};

export function useDocumentValuesFilter(
  key: string,
  pageTarget: "documents" | "content" = "documents",
): DocumentValuesFilter {
  const [rawValues, setValues] = useQueryState(key, contentFilterArrayParser);
  const values = useMemo(
    () =>
      (rawValues ?? []).flatMap((value) => {
        const trimmed = value.trim();
        return trimmed ? [trimmed] : [];
      }),
    [rawValues],
  );
  const setListPage = useListPageSetter(pageTarget);

  const set = useCallback(
    (next: string[]) => {
      flushNuqsUpdates(
        setValues(next.length > 0 ? next : null),
        setListPage(1),
      );
    },
    [setListPage, setValues],
  );

  const toggle = useCallback(
    (value: string) => {
      const next = values.includes(value)
        ? values.filter((v) => v !== value)
        : [...values, value];
      set(next);
    },
    [set, values],
  );

  const clear = useCallback(() => set([]), [set]);

  return {
    values,
    isActive: values.length > 0,
    toggle,
    set,
    clear,
  };
}
