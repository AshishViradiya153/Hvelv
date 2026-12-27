"use client";

import { useCallback, useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { TableRowsSkeleton } from "@hvelv/ui/components/dataTable/dtSkeleton";
import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { ListTodo } from "@hvelv/ui/components/icons";
import { Sortable, SortableContent } from "@hvelv/ui/components/sortable";
import { TableBody } from "@hvelv/ui/components/table";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { cn } from "@hvelv/ui/lib/utils";
import { type Row } from "@hvelv/ui/types/dataTable";

import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { TableEmptyState } from "@/components/common/tableEmptyState";
import {
  BOARD_TASK_STATUS_OPTIONS,
  getTasksColumnId,
  parseTaskFilterCsv,
  type Task,
  type TaskBoxFilter,
  type TaskRequestAttention,
} from "@/features/datarooms/lib";
import { useTasksTableData } from "@/features/datarooms/lib/tasksClient";
import { type BoardItemStatus } from "@/features/datarooms/schemas/board";
import { useMemberOptions } from "@/features/organization";

import { renderTaskRow } from "./renderTaskRow";
import { useTasksTableColumns } from "./TasksTableColumns";
import { TasksTableFilter } from "./TasksTableFilter";
import { TasksTableSortableOverlay } from "./TasksTableSortableOverlay";
import { useTaskActiveFilters } from "./useTaskActiveFilters";
import { useTaskRowActions } from "./useTaskRowActions";
import { useTasksTableReorder } from "./useTasksTableReorder";

interface TasksTableProps {
  tableId: string;
  sectionId?: string | undefined;
  unsectioned?: boolean | undefined;
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string;
  taskFilter: TaskBoxFilter;
  attention?: TaskRequestAttention | null | undefined;
  readOnly?: boolean | undefined;
  className?: string | undefined;
  onOpenTask: (taskId: string) => void;
  onDeleteTask: (task: Task) => void;
  onTasksMutate: () => void;
}

export function TasksTable({
  tableId,
  sectionId,
  unsectioned = false,
  organizationSlug,
  organizationId,
  dataRoomId,
  taskFilter,
  attention = null,
  readOnly = false,
  className,
  onOpenTask,
  onDeleteTask,
  onTasksMutate,
}: TasksTableProps) {
  const { t, i18n } = useLingui();

  const statusLabelByValue = useMemo(() => {
    const map = new Map<BoardItemStatus, string>();
    for (const option of BOARD_TASK_STATUS_OPTIONS) {
      map.set(option.value, i18n._(option.label));
    }
    return map;
  }, [i18n]);

  const tableState = useTasksTableData({
    organizationSlug,
    organizationId,
    dataRoomId,
    tableId,
    sectionId,
    unsectioned,
    taskFilter,
    attention,
  });

  const {
    queryKeys,
    titleColumnId,
    defaultSorting,
    sorting,
    items,
    pageCount,
    total: filteredTotal,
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
  } = tableState;

  const includeMemberIds = useMemo(
    () => [
      ...new Set([
        ...parseTaskFilterCsv(assigneeFilter),
        ...parseTaskFilterCsv(createdByFilter),
      ]),
    ],
    [assigneeFilter, createdByFilter],
  );
  const { members } = useMemberOptions({
    organizationSlug,
    organizationId,
    dataRoomId,
    enabled: includeMemberIds.length > 0,
    includeIds: includeMemberIds,
  });
  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members) {
      map.set(member.id, member.name?.trim() || member.email);
    }
    return map;
  }, [members]);

  const resolveNames = useCallback(
    (csv: string) =>
      parseTaskFilterCsv(csv)
        .map((id) => memberNameById.get(id) ?? id)
        .join(", "),
    [memberNameById],
  );

  const hasTableFilters = Boolean(
    titleFilter?.trim() ||
    statusFilter?.trim() ||
    assigneeFilter?.trim() ||
    startFrom?.trim() ||
    startTo?.trim() ||
    dueFrom?.trim() ||
    dueTo?.trim() ||
    actionTypes?.trim() ||
    createdByFilter?.trim(),
  );

  const {
    canReorder,
    displayItems: displayTasks,
    handleSortableMove,
    isSaving: isReorderSaving,
  } = useTasksTableReorder({
    items,
    sorting,
    defaultSorting,
    orderIndexColumnId: getTasksColumnId("orderIndex", tableId),
    taskFilter,
    hasActiveFilters: hasTableFilters,
    attention,
    isPaginated: pageCount > 1,
    readOnly,
    dataRoomId,
    organizationId,
    onReordered: onTasksMutate,
  });

  const {
    handleDuplicate,
    handleArchive,
    handleRestore,
    handleToggleComplete,
  } = useTaskRowActions({ dataRoomId, organizationId, onTasksMutate });

  const isArchivedView = taskFilter === "archived";

  const columns = useTasksTableColumns({
    tableId,
    organizationSlug,
    organizationId,
    dataRoomId,
    readOnly,
    isArchivedView,
    canReorder,
    titleColumnId,
    statusLabelByValue,
    onOpenTask,
    onDeleteTask,
    handleDuplicate,
    handleArchive,
    handleRestore,
    handleToggleComplete,
  });

  const { table } = useDataTable({
    data: displayTasks,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: defaultSorting,
      columnPinning: {
        start: ["drag", "complete"],
        end: [getTasksColumnId("action", tableId), "actions"],
      },
    },
    queryKeys,
    getRowId: (row) => row.id,
  });

  const clearTitleFilter = useCallback(() => {
    table.resetColumnFilters();
    void setTitleFilter(null);
  }, [setTitleFilter, table]);

  const clearAllFilters = useCallback(() => {
    table.resetColumnFilters();
    void setTitleFilter(null);
    void setStatusFilter(null);
    void setAssigneeFilter(null);
    void setStartFrom(null);
    void setStartTo(null);
    void setDueFrom(null);
    void setDueTo(null);
    void setActionTypes(null);
    void setCreatedByFilter(null);
  }, [
    setActionTypes,
    setAssigneeFilter,
    setCreatedByFilter,
    setDueFrom,
    setDueTo,
    setStartFrom,
    setStartTo,
    setStatusFilter,
    setTitleFilter,
    table,
  ]);

  const activeFilters = useTaskActiveFilters({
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
  });

  const renderRow = (row: Row<Task>) =>
    renderTaskRow({ row, canReorder, isReorderSaving });

  const tableNode = (
    <>
      <DataTable
        table={table}
        className={cn(className)}
        hidePagination={filteredTotal === 0}
        aria-busy={isPending || isFetching || undefined}
        renderTableBody={
          canReorder || isPending
            ? ({ children }) => {
                const body = (
                  <TableBody aria-busy={isPending || undefined}>
                    {isPending ? (
                      <TableRowsSkeleton
                        columnCount={table.getVisibleLeafColumns().length}
                        rowCount={perPage}
                      />
                    ) : (
                      children
                    )}
                  </TableBody>
                );
                return canReorder ? (
                  <SortableContent asChild withoutSlot>
                    {body}
                  </SortableContent>
                ) : (
                  body
                );
              }
            : undefined
        }
        renderCustomRow={canReorder ? renderRow : undefined}
        emptyState={
          <TableEmptyState
            icon={ListTodo}
            title={
              hasTitleFilter || hasTableFilters ? (
                <Trans>No tasks match your filters.</Trans>
              ) : (
                <Trans>No tasks on this page.</Trans>
              )
            }
            description={
              hasTitleFilter || hasTableFilters ? (
                <Trans>Try adjusting your search or filters.</Trans>
              ) : (
                <Trans>Add a task to get started.</Trans>
              )
            }
          />
        }
      >
        <TableToolbar table={table} disabled={isPending}>
          <TasksTableFilter
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            dataRoomId={dataRoomId}
            statusesRaw={statusFilter}
            onStatusesRawChange={(next) => void setStatusFilter(next)}
            assigneesRaw={assigneeFilter}
            onAssigneesRawChange={(next) => void setAssigneeFilter(next)}
            startFrom={startFrom}
            startTo={startTo}
            onStartRangeChange={({ from, to }) => {
              void setStartFrom(from);
              void setStartTo(to);
            }}
            dueFrom={dueFrom}
            dueTo={dueTo}
            onDueRangeChange={({ from, to }) => {
              void setDueFrom(from);
              void setDueTo(to);
            }}
            actionTypesRaw={actionTypes}
            onActionTypesRawChange={(next) => void setActionTypes(next)}
            createdByRaw={createdByFilter}
            onCreatedByRawChange={(next) => void setCreatedByFilter(next)}
          />
          <TableSortList table={table} align="end" disabled={isPending} />
        </TableToolbar>
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading tasks…`}
          </span>
        ) : null}
      </DataTable>

      <TableActiveFiltersBar
        items={activeFilters}
        onClearAll={clearAllFilters}
      />
    </>
  );

  if (!canReorder) return tableNode;

  return (
    <Sortable<Task>
      value={displayTasks}
      getItemValue={(item) => item.id}
      onMove={handleSortableMove}
      orientation="vertical"
      mouseActivationDistance={8}
    >
      {tableNode}
      <TasksTableSortableOverlay tasks={displayTasks} />
    </Sortable>
  );
}
