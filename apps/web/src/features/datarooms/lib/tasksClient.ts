"use client";

import { useEffect, useMemo, useRef } from "react";
import { parseAsInteger, parseAsString, useQueryState } from "nuqs";

import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";
import { getSortingStateParser } from "@hvelv/ui/lib/parsers";
import type { ExtendedColumnSort } from "@hvelv/ui/types/dataTable";

import { useResetPageBeyondCount, useServedPage } from "@/features/content";
import useTasksList from "@/features/datarooms/hooks/tasks/useTasksList";
import type { OrgScope } from "@/lib/query/orgScope";

import {
  getTasksColumnId,
  getTasksTableQueryKeys,
  getTasksTitleColumnId,
  TASKS_TABLE_PAGE_SIZE,
  type Task,
  type TaskBoxFilter,
  type TaskRequestAttention,
} from "./tasks";

export function useTasksTableData({
  organizationSlug,
  organizationId,
  dataRoomId,
  tableId,
  sectionId,
  unsectioned = false,
  taskFilter,
  attention,
}: OrgScope & {
  dataRoomId: string;
  tableId: string;
  sectionId?: string | undefined;
  unsectioned?: boolean | undefined;
  taskFilter: TaskBoxFilter;
  attention?: TaskRequestAttention | null | undefined;
}) {
  const queryKeys = getTasksTableQueryKeys(tableId);
  const titleColumnId = getTasksTitleColumnId(tableId);

  const columnIds = useMemo(
    () =>
      new Set([
        getTasksColumnId("title", tableId),
        getTasksColumnId("status", tableId),
        getTasksColumnId("assignees", tableId),
        getTasksColumnId("startAt", tableId),
        getTasksColumnId("dueAt", tableId),
        getTasksColumnId("comments", tableId),
        getTasksColumnId("orderIndex", tableId),
      ]),
    [tableId],
  );

  const defaultSorting = useMemo(
    () =>
      [
        {
          id: getTasksColumnId("orderIndex", tableId),
          desc: true,
        },
      ] as ExtendedColumnSort<Task>[],
    [tableId],
  );

  const [page, setPage] = useQueryState(
    queryKeys.page,
    parseAsInteger.withOptions(NUQS_OPTIONS).withDefault(1),
  );
  const [perPage] = useQueryState(
    queryKeys.perPage,
    parseAsInteger.withOptions(NUQS_OPTIONS).withDefault(TASKS_TABLE_PAGE_SIZE),
  );
  const [titleFilter, setTitleFilter] = useQueryState(
    titleColumnId,
    // Throttled: each keystroke would otherwise mint a fetch + cache entry.
    parseAsString.withOptions({
      ...NUQS_OPTIONS,
      limitUrlUpdates: { method: "throttle", timeMs: 400 },
    }),
  );
  const [statusFilter, setStatusFilter] = useQueryState(
    queryKeys.statuses,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [assigneeFilter, setAssigneeFilter] = useQueryState(
    queryKeys.assignees,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [startFrom, setStartFrom] = useQueryState(
    queryKeys.startFrom,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [startTo, setStartTo] = useQueryState(
    queryKeys.startTo,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [dueFrom, setDueFrom] = useQueryState(
    queryKeys.dueFrom,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [dueTo, setDueTo] = useQueryState(
    queryKeys.dueTo,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [actionTypes, setActionTypes] = useQueryState(
    queryKeys.actionTypes,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [createdByFilter, setCreatedByFilter] = useQueryState(
    queryKeys.createdBy,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const [sorting] = useQueryState(
    queryKeys.sort,
    getSortingStateParser<Task>(columnIds)
      .withOptions(NUQS_OPTIONS)
      .withDefault(defaultSorting),
  );

  const sortParam = sorting.length > 0 ? JSON.stringify(sorting) : undefined;

  const listQuerySignature = `${titleFilter ?? ""}\0${sortParam ?? ""}\0${taskFilter}\0${attention ?? ""}\0${statusFilter ?? ""}\0${assigneeFilter ?? ""}\0${startFrom ?? ""}\0${startTo ?? ""}\0${dueFrom ?? ""}\0${dueTo ?? ""}\0${actionTypes ?? ""}\0${createdByFilter ?? ""}`;

  const previousListQuerySignature = useRef(listQuerySignature);

  useEffect(() => {
    if (previousListQuerySignature.current !== listQuerySignature) {
      previousListQuerySignature.current = listQuerySignature;
      void setPage(1);
    }
  }, [listQuerySignature, setPage]);

  const {
    items,
    total,
    pageCount,
    servedPage,
    isPlaceholderData,
    isPending,
    isFetching,
  } = useTasksList({
    organizationSlug,
    organizationId,
    dataroomId: dataRoomId,
    sectionId,
    unsectioned,
    page,
    perPage,
    sort: sortParam,
    title: titleFilter,
    taskFilter,
    attention,
    statuses: statusFilter,
    assignees: assigneeFilter,
    startFrom,
    startTo,
    dueFrom,
    dueTo,
    actionTypes,
    createdBy: createdByFilter,
  });

  useServedPage(servedPage, page, setPage, isPlaceholderData);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: !isPending,
  });

  const hasTitleFilter = Boolean(titleFilter?.trim());

  return {
    queryKeys,
    titleColumnId,
    defaultSorting,
    sorting,
    items,
    pageCount,
    total,
    perPage,
    isPending,
    isFetching,
    hasTitleFilter,
    titleFilter,
    setTitleFilter,
    statusFilter,
    setStatusFilter,
    assigneeFilter,
    setAssigneeFilter,
    startFrom,
    setStartFrom,
    startTo,
    setStartTo,
    dueFrom,
    setDueFrom,
    dueTo,
    setDueTo,
    actionTypes,
    setActionTypes,
    createdByFilter,
    setCreatedByFilter,
  };
}
