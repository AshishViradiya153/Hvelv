"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { type TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import {
  parseTaskActionTypes,
  parseTaskStatuses,
} from "@/features/datarooms/lib";
import { type BoardItemStatus } from "@/features/datarooms/schemas/board";

export function useTaskActiveFilters({
  titleFilter,
  statusFilter,
  assigneeFilter,
  startFrom,
  startTo,
  dueFrom,
  dueTo,
  actionTypes,
  createdByFilter,
  statusLabelByValue,
  resolveNames,
  clearTitleFilter,
  setStatusFilter,
  setAssigneeFilter,
  setStartFrom,
  setStartTo,
  setDueFrom,
  setDueTo,
  setActionTypes,
  setCreatedByFilter,
}: {
  titleFilter: string | null;
  statusFilter: string | null;
  assigneeFilter: string | null;
  startFrom: string | null;
  startTo: string | null;
  dueFrom: string | null;
  dueTo: string | null;
  actionTypes: string | null;
  createdByFilter: string | null;
  statusLabelByValue: Map<BoardItemStatus, string>;
  resolveNames: (csv: string) => string;
  clearTitleFilter: () => void;
  setStatusFilter: (value: string | null) => unknown;
  setAssigneeFilter: (value: string | null) => unknown;
  setStartFrom: (value: string | null) => unknown;
  setStartTo: (value: string | null) => unknown;
  setDueFrom: (value: string | null) => unknown;
  setDueTo: (value: string | null) => unknown;
  setActionTypes: (value: string | null) => unknown;
  setCreatedByFilter: (value: string | null) => unknown;
}): TableActiveFilter[] {
  const { t } = useLingui();

  return useMemo(() => {
    const items: TableActiveFilter[] = [];

    const query = titleFilter?.trim();
    if (query) {
      items.push({
        id: "task-title-search",
        label: (
          <>
            {t`Title`}: {query}
          </>
        ),
        removeTooltip: t`Remove title search`,
        onRemove: clearTitleFilter,
      });
    }

    const statusQuery = statusFilter?.trim();
    if (statusQuery) {
      const labels = parseTaskStatuses(statusQuery)
        .map((s) => statusLabelByValue.get(s) ?? s)
        .join(", ");
      items.push({
        id: "task-status-filter",
        label: (
          <>
            {t`Status`}: {labels}
          </>
        ),
        removeTooltip: t`Clear status filter`,
        onRemove: () => void setStatusFilter(null),
      });
    }

    const assigneesQuery = assigneeFilter?.trim();
    if (assigneesQuery) {
      items.push({
        id: "task-assignees-filter",
        label: (
          <>
            {t`Assignees`}: {resolveNames(assigneesQuery)}
          </>
        ),
        removeTooltip: t`Clear assignee filter`,
        onRemove: () => void setAssigneeFilter(null),
      });
    }

    const startRangeLabel =
      startFrom?.trim() || startTo?.trim()
        ? `${startFrom?.trim() || "…"} → ${startTo?.trim() || "…"}`
        : null;
    if (startRangeLabel) {
      items.push({
        id: "task-start-range",
        label: (
          <>
            {t`Start date`}: {startRangeLabel}
          </>
        ),
        removeTooltip: t`Clear start date filter`,
        onRemove: () => {
          void setStartFrom(null);
          void setStartTo(null);
        },
      });
    }

    const dueRangeLabel =
      dueFrom?.trim() || dueTo?.trim()
        ? `${dueFrom?.trim() || "…"} → ${dueTo?.trim() || "…"}`
        : null;
    if (dueRangeLabel) {
      items.push({
        id: "task-due-range",
        label: (
          <>
            {t`Due date`}: {dueRangeLabel}
          </>
        ),
        removeTooltip: t`Clear due date filter`,
        onRemove: () => {
          void setDueFrom(null);
          void setDueTo(null);
        },
      });
    }

    const actionQuery = actionTypes?.trim();
    if (actionQuery) {
      const actionLabels: Record<string, string> = {
        LINK: t`Link`,
        FILE_DOWNLOAD: t`File download`,
        FILE_UPLOAD: t`Upload file`,
        NONE: t`No action`,
      };
      const labels = parseTaskActionTypes(actionQuery)
        .map((value) => actionLabels[value] ?? value)
        .join(", ");
      items.push({
        id: "task-action-filter",
        label: (
          <>
            {t`Action`}: {labels}
          </>
        ),
        removeTooltip: t`Clear action filter`,
        onRemove: () => void setActionTypes(null),
      });
    }

    const createdByQuery = createdByFilter?.trim();
    if (createdByQuery) {
      items.push({
        id: "task-created-by-filter",
        label: (
          <>
            {t`Created by`}: {resolveNames(createdByQuery)}
          </>
        ),
        removeTooltip: t`Clear created-by filter`,
        onRemove: () => void setCreatedByFilter(null),
      });
    }

    return items;
  }, [
    actionTypes,
    assigneeFilter,
    clearTitleFilter,
    createdByFilter,
    dueFrom,
    dueTo,
    resolveNames,
    setActionTypes,
    setAssigneeFilter,
    setCreatedByFilter,
    setDueFrom,
    setDueTo,
    setStartFrom,
    setStartTo,
    setStatusFilter,
    startFrom,
    startTo,
    statusFilter,
    statusLabelByValue,
    t,
    titleFilter,
  ]);
}
