"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import type { FilterCheckboxOption } from "@/components/common/filterPopoverCheckboxList";
import { usePickerRange } from "@/features/content";
import {
  BOARD_TASK_STATUS_OPTIONS,
  parseTaskActionTypes,
  parseTaskFilterCsv,
  parseTaskStatuses,
  serializeTaskFilterCsv,
  type TaskActionFilter,
} from "@/features/datarooms/lib";
import type { BoardItemStatus } from "@/features/datarooms/schemas/board";
import { useMemberOptions } from "@/features/organization";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { pickerFromUtc } from "@/lib/localization/pickerUtc";
import type { OrgScope } from "@/lib/query/orgScope";

export type FilterPanel =
  "menu" | "status" | "assignees" | "start" | "due" | "action" | "createdBy";

export type FilterMenuEntry = {
  label: string;
  panel: FilterPanel;
};

export type TasksTableFilterProps = OrgScope & {
  dataRoomId: string;
  statusesRaw: string | null;
  onStatusesRawChange: (next: string | null) => void;
  assigneesRaw: string | null;
  onAssigneesRawChange: (next: string | null) => void;
  startFrom: string | null;
  startTo: string | null;
  onStartRangeChange: (next: {
    from: string | null;
    to: string | null;
  }) => void;
  dueFrom: string | null;
  dueTo: string | null;
  onDueRangeChange: (next: { from: string | null; to: string | null }) => void;
  actionTypesRaw: string | null;
  onActionTypesRawChange: (next: string | null) => void;
  createdByRaw: string | null;
  onCreatedByRawChange: (next: string | null) => void;
};

export function useTasksTableFilter(props: TasksTableFilterProps) {
  const {
    organizationSlug,
    organizationId,
    dataRoomId,
    statusesRaw,
    onStatusesRawChange,
    assigneesRaw,
    onAssigneesRawChange,
    startFrom,
    startTo,
    onStartRangeChange,
    dueFrom,
    dueTo,
    onDueRangeChange,
    actionTypesRaw,
    onActionTypesRawChange,
    createdByRaw,
    onCreatedByRawChange,
  } = props;

  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const timeZone = useResolvedTimezone();
  const includeMemberIds = useMemo(
    () => [
      ...new Set([
        ...parseTaskFilterCsv(assigneesRaw),
        ...parseTaskFilterCsv(createdByRaw),
      ]),
    ],
    [assigneesRaw, createdByRaw],
  );
  const { members, setSearch: setMemberSearch } = useMemberOptions({
    organizationSlug,
    organizationId,
    dataRoomId,
    enabled: open,
    includeIds: includeMemberIds,
  });
  const [panel, setPanel] = useState<FilterPanel>("menu");

  const {
    draftRange,
    setDraftRange,
    resetDraft,
    initDraft,
    commitDraft,
    canApply,
    hasDraftSelection,
  } = usePickerRange();

  const statusSelected = useMemo(
    () => new Set(parseTaskStatuses(statusesRaw)),
    [statusesRaw],
  );
  const isStatusActive = statusSelected.size > 0;

  const assigneeSelected = useMemo(
    () => new Set(parseTaskFilterCsv(assigneesRaw)),
    [assigneesRaw],
  );
  const isAssigneeActive = assigneeSelected.size > 0;

  const actionSelected = useMemo(
    () => new Set(parseTaskActionTypes(actionTypesRaw)),
    [actionTypesRaw],
  );
  const isActionActive = actionSelected.size > 0;

  const createdBySelected = useMemo(
    () => new Set(parseTaskFilterCsv(createdByRaw)),
    [createdByRaw],
  );
  const isCreatedByActive = createdBySelected.size > 0;

  const isStartActive = Boolean(startFrom || startTo);
  const isDueActive = Boolean(dueFrom || dueTo);

  const isAnyFilterActive =
    isStatusActive ||
    isAssigneeActive ||
    isStartActive ||
    isDueActive ||
    isActionActive ||
    isCreatedByActive;

  const filterMenuEntries = useMemo((): FilterMenuEntry[] => {
    const entries: FilterMenuEntry[] = [
      { label: t`Action`, panel: "action" },
      { label: t`Assignees`, panel: "assignees" },
      { label: t`Created by`, panel: "createdBy" },
      { label: t`Due date`, panel: "due" },
      { label: t`Start date`, panel: "start" },
      { label: t`Status`, panel: "status" },
    ];
    entries.sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
    );
    return entries;
  }, [t]);

  const statusOptions = useMemo(() => {
    return BOARD_TASK_STATUS_OPTIONS.map(
      (option): FilterCheckboxOption<BoardItemStatus> => ({
        value: option.value,
        label: t(option.label),
      }),
    );
  }, [t]);

  const assigneeOptions = useMemo(() => {
    return members.map((m): FilterCheckboxOption<string> => ({
      value: m.id,
      label: m.name?.trim() || m.email,
    }));
  }, [members]);

  const actionOptions = useMemo(
    (): FilterCheckboxOption<TaskActionFilter>[] => [
      { value: "LINK", label: t`Link` },
      { value: "FILE_DOWNLOAD", label: t`File download` },
      { value: "FILE_UPLOAD", label: t`Upload file` },
      { value: "NONE", label: t`No action` },
    ],
    [t],
  );

  const activeDateFilter = useMemo(() => {
    if (panel === "due") {
      return {
        isActive: isDueActive,
        apply: onDueRangeChange,
      };
    }
    if (panel === "start") {
      return {
        isActive: isStartActive,
        apply: onStartRangeChange,
      };
    }
    return null;
  }, [isDueActive, isStartActive, onDueRangeChange, onStartRangeChange, panel]);

  const resetPanelState = useCallback(() => {
    setPanel("menu");
    resetDraft();
    setMemberSearch("");
  }, [resetDraft, setMemberSearch]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (!nextOpen) resetPanelState();
    },
    [resetPanelState],
  );

  const openFilterPanel = useCallback(
    (nextPanel: FilterPanel) => {
      if (nextPanel === "start" || nextPanel === "due") {
        const fromIso = nextPanel === "due" ? dueFrom : startFrom;
        const toIso = nextPanel === "due" ? dueTo : startTo;
        initDraft(pickerFromUtc(fromIso, toIso, timeZone));
      }
      setMemberSearch("");
      setPanel(nextPanel);
    },
    [dueFrom, dueTo, initDraft, setMemberSearch, startFrom, startTo, timeZone],
  );

  const handlePanelBack = useCallback(() => {
    resetPanelState();
  }, [resetPanelState]);

  const handleApplyDate = useCallback(() => {
    if (!activeDateFilter) return;

    const committed = commitDraft(timeZone);
    if (!committed) return;

    activeDateFilter.apply({
      from: committed.fromIso,
      to: committed.toIso,
    });
    setOpen(false);
    resetPanelState();
  }, [activeDateFilter, commitDraft, resetPanelState, timeZone]);

  const handleClearDatePanel = useCallback(() => {
    if (!activeDateFilter) return;

    activeDateFilter.apply({ from: null, to: null });
    setOpen(false);
    resetPanelState();
  }, [activeDateFilter, resetPanelState]);

  const clearAllFilters = useCallback(() => {
    onStatusesRawChange(null);
    onAssigneesRawChange(null);
    onStartRangeChange({ from: null, to: null });
    onDueRangeChange({ from: null, to: null });
    onActionTypesRawChange(null);
    onCreatedByRawChange(null);
    setOpen(false);
    resetPanelState();
  }, [
    onActionTypesRawChange,
    onAssigneesRawChange,
    onCreatedByRawChange,
    onDueRangeChange,
    onStartRangeChange,
    onStatusesRawChange,
    resetPanelState,
  ]);

  const toggleStatus = useCallback(
    (value: BoardItemStatus) => {
      const next = new Set(statusSelected);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      onStatusesRawChange(serializeTaskFilterCsv(Array.from(next)));
    },
    [onStatusesRawChange, statusSelected],
  );

  const toggleAssignee = useCallback(
    (value: string) => {
      const next = new Set(assigneeSelected);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      onAssigneesRawChange(serializeTaskFilterCsv(Array.from(next)));
    },
    [assigneeSelected, onAssigneesRawChange],
  );

  const toggleCreatedBy = useCallback(
    (value: string) => {
      const next = new Set(createdBySelected);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      onCreatedByRawChange(serializeTaskFilterCsv(Array.from(next)));
    },
    [createdBySelected, onCreatedByRawChange],
  );

  const toggleActionType = useCallback(
    (value: TaskActionFilter) => {
      const next = new Set(actionSelected);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      onActionTypesRawChange(serializeTaskFilterCsv(Array.from(next)));
    },
    [actionSelected, onActionTypesRawChange],
  );

  return {
    open,
    handleOpenChange,
    panel,
    filterMenuEntries,
    openFilterPanel,
    clearAllFilters,
    handlePanelBack,
    isAnyFilterActive,
    statusOptions,
    statusSelected,
    isStatusActive,
    toggleStatus,
    assigneeOptions,
    assigneeSelected,
    isAssigneeActive,
    toggleAssignee,
    actionOptions,
    actionSelected,
    isActionActive,
    toggleActionType,
    createdBySelected,
    isCreatedByActive,
    toggleCreatedBy,
    onStatusesRawChange,
    onAssigneesRawChange,
    onActionTypesRawChange,
    onCreatedByRawChange,
    draftRange,
    setDraftRange,
    handleApplyDate,
    handleClearDatePanel,
    resetPanelState,
    canApply,
    hasDraftSelection,
    activeDateFilter,
    timeZone,
    setMemberSearch,
  };
}
