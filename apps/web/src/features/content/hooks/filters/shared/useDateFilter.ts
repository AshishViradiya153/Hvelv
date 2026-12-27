"use client";

import { useCallback, useMemo } from "react";
import { useQueryState } from "nuqs";

import {
  useListPageSetter,
  type ListPageSetter,
} from "@/features/content/hooks/filters/shared/useListPageSetter";
import {
  dateFilterIsoParser,
  flushNuqsUpdates,
  getDateFilterPageKey,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import {
  dateFilterTimestamps,
  type DateFilterIso,
  type DateFilterKeys,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { QUERY_KEYS, type QueryTarget } from "@/lib/constants/tableQueryKeys";

export type DateFilterInput =
  | QueryTarget
  | {
      keys: DateFilterKeys;
      listPageTarget?: QueryTarget | undefined;
    };

type ResolvedDateFilterInput = {
  fromKey: string;
  toKey: string;
  listPageTarget?: QueryTarget | undefined;
};

function resolveDateFilterInput(
  input: DateFilterInput,
): ResolvedDateFilterInput {
  if (typeof input === "string") {
    const keys = QUERY_KEYS[input];
    return {
      fromKey: keys.createdFrom,
      toKey: keys.createdTo,
      listPageTarget: input,
    };
  }
  return {
    fromKey: input.keys.from,
    toKey: input.keys.to,
    listPageTarget: input.listPageTarget,
  };
}

export type DateFilterController = {
  fromIso?: string | undefined;
  toIso?: string | undefined;
  dateFilter: DateFilterIso;
  isActive: boolean;
  applyDateFilter: (nextFromIso: string, nextToIso: string) => void;
  clearDateFilter: () => void;
};

export function useDateFilter(input: DateFilterInput): DateFilterController {
  const { fromKey, toKey, listPageTarget } = resolveDateFilterInput(input);
  const shouldResetListPage =
    listPageTarget !== undefined &&
    getDateFilterPageKey(listPageTarget) !== undefined;
  const setListPage: ListPageSetter = useListPageSetter(
    listPageTarget ?? "links",
  );

  const [fromIso, setFromIso] = useQueryState(fromKey, dateFilterIsoParser);
  const [toIso, setToIso] = useQueryState(toKey, dateFilterIsoParser);

  const dateFilter = useMemo((): DateFilterIso => {
    return {
      fromIso: fromIso ?? undefined,
      toIso: toIso ?? undefined,
    };
  }, [fromIso, toIso]);

  const isActive = Boolean(fromIso ?? toIso);

  const applyDateFilter = useCallback(
    (nextFromIso: string, nextToIso: string) => {
      const updates = [setFromIso(nextFromIso), setToIso(nextToIso)];
      if (shouldResetListPage) {
        updates.push(setListPage(1));
      }
      flushNuqsUpdates(...updates);
    },
    [shouldResetListPage, setFromIso, setListPage, setToIso],
  );

  const clearDateFilter = useCallback(() => {
    const updates = [setFromIso(null), setToIso(null)];
    if (shouldResetListPage) {
      updates.push(setListPage(1));
    }
    flushNuqsUpdates(...updates);
  }, [shouldResetListPage, setFromIso, setListPage, setToIso]);

  return {
    fromIso: dateFilter.fromIso,
    toIso: dateFilter.toIso,
    dateFilter,
    isActive,
    applyDateFilter,
    clearDateFilter,
  };
}

export function useDateFilterTimestamps(target: QueryTarget) {
  const keys = QUERY_KEYS[target];

  const [fromIso] = useQueryState(keys.createdFrom, dateFilterIsoParser);
  const [toIso] = useQueryState(keys.createdTo, dateFilterIsoParser);
  const isActive = Boolean(fromIso ?? toIso);
  const timestamps = dateFilterTimestamps({
    fromIso: fromIso ?? undefined,
    toIso: toIso ?? undefined,
  });

  return {
    since: timestamps?.since,
    until: timestamps?.until,
    isActive,
  };
}
