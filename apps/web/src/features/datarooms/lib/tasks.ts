import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import {
  BOARD_ITEM_STATUSES,
  type BoardItemStatus,
} from "@/features/datarooms/schemas/board";
import {
  firmClosed,
  isDueDateElapsed,
  type RequestStatus,
} from "@/features/datarooms/schemas/requests";
import type { MemberOption } from "@/features/organization";
import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";

const BOARD_ITEM_STATUS_SET = new Set<BoardItemStatus>(BOARD_ITEM_STATUSES);

export type TaskAssignee = {
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
};

export type Task = {
  id: string;
  title: string;
  status: BoardItemStatus;
  requestStatus: RequestStatus | null;
  startAt: string | null;
  dueAt: string | null;
  orderIndex: string;
  sectionId: string | null;
  assignees: TaskAssignee[];
  commentCount: number;
  action: BoardItemAction | null;
};

export type TaskSectionSummary = {
  id: string;
  name: string;
  description: string | null;
  orderIndex: number;
  taskCount: number;
};

export type TaskBoxFilterCounts = Record<TaskBoxFilter, number>;

export type TaskSummary = {
  boxCounts: TaskBoxFilterCounts;
  total: number;
  sections: TaskSectionSummary[];
  unSectionedTaskCount: number;
  awaitingReview: number;
  overdueRequests: number;
};

export type Tasks = {
  items: Task[];
  total: number;
  pageCount: number;
  servedPage: number;
};

export type BoardTaskStatus = BoardItemStatus;

export type TaskBoxFilter =
  "open" | "overdue" | "complete" | "cancelled" | "archived" | "all";

const TASK_REQUEST_ATTENTIONS = ["needs_review", "overdue_request"] as const;

export type TaskRequestAttention = (typeof TASK_REQUEST_ATTENTIONS)[number];

const TASK_REQUEST_ATTENTION_SET = new Set<string>(TASK_REQUEST_ATTENTIONS);

export function parseTaskRequestAttention(
  raw: string | null | undefined,
): TaskRequestAttention | undefined {
  if (!raw?.trim()) return undefined;
  return TASK_REQUEST_ATTENTION_SET.has(raw)
    ? (raw as TaskRequestAttention)
    : undefined;
}

export const OPEN_TASK_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
] as const satisfies readonly BoardItemStatus[];

const OPEN_TASK_STATUS_SET = new Set<string>(OPEN_TASK_STATUSES);

export function showTaskDueAsOverdue(task: {
  dueAt: string | null;
  status: BoardItemStatus;
  requestStatus: RequestStatus | null;
}): boolean {
  if (!isDueDateElapsed(task.dueAt)) return false;
  if (OPEN_TASK_STATUS_SET.has(task.status)) return true;
  if (task.status === "CANCELLED") return false;
  return task.requestStatus != null && !firmClosed(task.requestStatus);
}

export const DEFAULT_TASK_BOX_FILTER: TaskBoxFilter = "open";

export const TASK_BOX_FILTER_OPTIONS = [
  { label: msg`Open`, value: "open" as const },
  { label: msg`Overdue`, value: "overdue" as const },
  { label: msg`Complete`, value: "complete" as const },
  { label: msg`Cancelled`, value: "cancelled" as const },
  { label: msg`Archived`, value: "archived" as const },
  { label: msg`All`, value: "all" as const },
] as const;

const TASK_BOX_FILTER_SET = new Set<TaskBoxFilter>(
  TASK_BOX_FILTER_OPTIONS.map((option) => option.value),
);

export function parseTaskBoxFilterParam(
  raw: string | null | undefined,
): TaskBoxFilter | undefined {
  if (!raw) return undefined;
  return TASK_BOX_FILTER_SET.has(raw as TaskBoxFilter)
    ? (raw as TaskBoxFilter)
    : undefined;
}

export function taskFilterToApi(filter: TaskBoxFilter): string | undefined {
  return filter === "all" ? undefined : filter;
}

export function taskBoxFilterParams(filter: TaskBoxFilter): {
  statuses?: BoardItemStatus[] | undefined;
  overdue?: boolean | undefined;
  archivedOnly?: boolean | undefined;
} {
  switch (filter) {
    case "open":
      return { statuses: [...OPEN_TASK_STATUSES] };
    case "complete":
      return { statuses: ["COMPLETE"] };
    case "cancelled":
      return { statuses: ["CANCELLED"] };
    case "overdue":
      return { overdue: true };
    case "archived":
      return { archivedOnly: true };
    case "all":
      return {};
  }
}

export function parseTaskFilterCsv(raw: string | null | undefined): string[] {
  const value = raw?.trim();
  if (!value) return [];
  const parsed: string[] = [];
  const seen = new Set<string>();
  for (const part of value.split(",")) {
    const item = part.trim();
    if (!item || seen.has(item)) continue;
    if (parsed.length >= MAX_FILTER_IDS) break;
    seen.add(item);
    parsed.push(item);
  }
  return parsed;
}

export function serializeTaskFilterCsv(
  values: readonly string[],
): string | null {
  return values.length > 0 ? values.join(",") : null;
}

export function parseTaskStatuses(
  raw: string | null | undefined,
): BoardItemStatus[] {
  const parsed: BoardItemStatus[] = [];
  const seen = new Set<BoardItemStatus>();
  for (const part of parseTaskFilterCsv(raw)) {
    const status = part as BoardItemStatus;
    if (!BOARD_ITEM_STATUS_SET.has(status)) continue;
    if (seen.has(status)) continue;
    seen.add(status);
    parsed.push(status);
  }
  return parsed;
}

export function parseTaskStatusesParam(
  raw: string | null | undefined,
): BoardItemStatus[] | undefined {
  const parsed = parseTaskStatuses(raw);
  return parsed.length > 0 ? parsed : undefined;
}

const TASK_ACTION_FILTER_VALUES = [
  "LINK",
  "FILE_DOWNLOAD",
  "FILE_UPLOAD",
  "NONE",
] as const;

export type TaskActionFilter = (typeof TASK_ACTION_FILTER_VALUES)[number];

const TASK_ACTION_FILTER_SET = new Set<TaskActionFilter>(
  TASK_ACTION_FILTER_VALUES,
);

export function parseTaskActionTypes(
  raw: string | null | undefined,
): TaskActionFilter[] {
  return parseTaskFilterCsv(raw).filter((v): v is TaskActionFilter =>
    TASK_ACTION_FILTER_SET.has(v as TaskActionFilter),
  );
}

export function parseTaskActionTypesParam(
  raw: string | undefined,
): TaskActionFilter[] | undefined {
  const parsed = parseTaskActionTypes(raw);
  return parsed.length > 0 ? parsed : undefined;
}

export const BOARD_TASK_STATUS_OPTIONS = [
  { label: msg`Open`, value: "OPEN" as const },
  { label: msg`In Progress`, value: "IN_PROGRESS" as const },
  { label: msg`Complete`, value: "COMPLETE" as const },
  { label: msg`Cancelled`, value: "CANCELLED" as const },
] as const;

export function isBoardItemDisabled(status: BoardItemStatus): boolean {
  return status === "COMPLETE" || status === "CANCELLED";
}

export const BOARD_TASK_STATUS_COLORS: Record<BoardTaskStatus, string> = {
  OPEN: "bg-info/10 text-info",
  IN_PROGRESS: "bg-warning/10 text-warning",
  COMPLETE: "bg-success/10 text-success",
  CANCELLED: "bg-muted text-muted-foreground",
};

export const TASK_BOX_FILTER_COLORS: Record<TaskBoxFilter, string> = {
  open: "bg-info/10 text-info",
  overdue: "bg-destructive/10 text-destructive",
  complete: BOARD_TASK_STATUS_COLORS.COMPLETE,
  cancelled: BOARD_TASK_STATUS_COLORS.CANCELLED,
  archived: "bg-chart-2/15 text-chart-2",
  all: "bg-foreground/5 text-foreground",
};

export const TASK_BOX_FILTER_RING_COLORS: Record<TaskBoxFilter, string> = {
  open: "ring-info/40",
  overdue: "ring-destructive/40",
  complete: "ring-success/40",
  cancelled: "ring-muted-foreground/40",
  archived: "ring-chart-2/40",
  all: "ring-foreground/30",
};

export function boardStatusDropdownOptions(
  translate: (descriptor: MessageDescriptor) => string,
): Array<{ value: BoardItemStatus; label: string }> {
  return BOARD_TASK_STATUS_OPTIONS.map((option) => ({
    value: option.value,
    label: translate(option.label),
  }));
}

export const TASKS_TABLE_PAGE_SIZE = 10;

export function getTasksTableQueryKeys(tableId: string) {
  const scope = tableId === "ungrouped" ? "u" : tableId;
  return {
    page: `dtP_${scope}`,
    perPage: `dtPP_${scope}`,
    sort: `dtS_${scope}`,
    statuses: `dtFS_${scope}`,
    assignees: `dtFA_${scope}`,
    startFrom: `dtFStF_${scope}`,
    startTo: `dtFStT_${scope}`,
    dueFrom: `dtFDuF_${scope}`,
    dueTo: `dtFDuT_${scope}`,
    actionTypes: `dtFAct_${scope}`,
    createdBy: `dtFCb_${scope}`,
  } as const;
}

export function getTasksColumnId(
  base:
    | "title"
    | "status"
    | "assignees"
    | "startAt"
    | "dueAt"
    | "comments"
    | "orderIndex"
    | "action",
  tableId: string,
) {
  return `dt:${base}:${tableId}`;
}

export function getTasksTitleColumnId(tableId: string) {
  return getTasksColumnId("title", tableId);
}

export const TASK_SECTION_NONE = "__none__";
export function sectionIdToFormValue(sectionId: string | null | undefined) {
  return sectionId ?? TASK_SECTION_NONE;
}

export function formValueToSectionId(value: string): string | null {
  return value === TASK_SECTION_NONE ? null : value;
}

export function taskSectionOptions(
  sections: TaskSectionSummary[],
  noSectionLabel: string,
): DropdownOption[] {
  return [
    { value: TASK_SECTION_NONE, label: noSectionLabel },
    ...sections.map((section) => ({
      value: section.id,
      label: section.name,
    })),
  ];
}

export function taskAssigneeOptions(members: MemberOption[]) {
  return members.map((member) => {
    const trimmedName = member.name?.trim();
    const displayName = trimmedName || member.email;

    return {
      id: member.id,
      name: displayName,
      optionLabel: displayName,
      searchKeywords: [member.email],
      color: null,
    };
  });
}
