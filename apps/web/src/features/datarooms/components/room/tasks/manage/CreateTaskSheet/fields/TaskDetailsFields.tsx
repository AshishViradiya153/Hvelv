"use client";

import type { Dispatch, SetStateAction } from "react";
import type { UseFormReturn } from "react-hook-form";

import type { TagOption } from "@hvelv/ui/components/tagMultiSelect";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import {
  TaskCollapsibleSections,
  type TaskOpenSections,
} from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet/shell/TaskCollapsibleSections";
import { ActionField } from "@/features/datarooms/components/room/tasks/manage/task-actions/field";
import type { TaskPatch } from "@/features/datarooms/components/room/tasks/manage/useLazyTaskPersist";
import {
  isBoardItemDisabled,
  type BoardTaskStatus,
} from "@/features/datarooms/lib";
import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import type {
  BoardItemActionType,
  BoardItemRequestStatus,
} from "@/features/datarooms/schemas/board";
import type { BoardItemSubmissionSummary } from "@/lib/actions/board";

import { TaskAssigneeField } from "./TaskAssigneeField";
import { TaskDatesFields } from "./TaskDatesFields";
import { TaskDescriptionField } from "./TaskDescriptionField";
import { TaskSectionField } from "./TaskSectionField";
import { TaskStatusField } from "./TaskStatusField";
import { TaskTitleField } from "./TaskTitleField";

export interface Props {
  form: UseFormReturn<TaskValues>;
  isFormDisabled: boolean;
  hasPersistedTask: boolean;
  taskId: string | null;
  isEditingTitle: boolean;
  setIsEditingTitle: (editing: boolean) => void;
  parentTask: { id: string; title: string } | null;
  openTaskDetails: (taskId: string) => void;
  statusOptions: DropdownOption[];
  assigneeOptions: TagOption[];
  sectionSelectOptions: DropdownOption[];
  showSectionField: boolean;
  startAt: string | undefined;
  dueAt: string | undefined;
  status: BoardTaskStatus;
  boardItemAction: BoardItemAction | null;
  isBusy: boolean;
  onConfigureAction: (type: BoardItemActionType) => void;
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
  notifyTasksBoardChanged: () => void;
  openSections: TaskOpenSections;
  onOpenSectionsChange: Dispatch<SetStateAction<TaskOpenSections>>;
  saveTitle: (title: string) => void;
  saveDescription: (description: string) => void;
  saveStatus: (status: BoardTaskStatus) => void;
  saveAssignees: (assigneeIds: string[]) => void;
  saveStartAt: (startAt: string | null) => void;
  saveDueAt: (dueAt: string | null) => void;
  saveSectionId: (sectionFormValue: string) => void;
  scheduleTextSave: (patch: Pick<TaskPatch, "title" | "description">) => void;
  cancelPendingTextPersist: () => void;
  requestStatus: BoardItemRequestStatus | null;
  submissions: BoardItemSubmissionSummary[];
  onSubmissionReviewed: (outcome: {
    requestStatus: BoardItemRequestStatus;
    submissions: BoardItemSubmissionSummary[];
  }) => void;
}

export function TaskDetailsFields(props: Props) {
  const {
    form,
    isFormDisabled,
    hasPersistedTask,
    taskId,
    isEditingTitle,
    setIsEditingTitle,
    parentTask,
    openTaskDetails,
    statusOptions,
    assigneeOptions,
    sectionSelectOptions,
    showSectionField,
    startAt,
    dueAt,
    status,
    boardItemAction,
    isBusy,
    onConfigureAction,
    organizationSlug,
    dataRoomId,
    organizationId,
    notifyTasksBoardChanged,
    openSections,
    onOpenSectionsChange,
    saveTitle,
    saveDescription,
    saveStatus,
    saveAssignees,
    saveStartAt,
    saveDueAt,
    saveSectionId,
    scheduleTextSave,
    cancelPendingTextPersist,
    requestStatus,
    submissions,
    onSubmissionReviewed,
  } = props;

  const showSubmissionReview =
    !parentTask &&
    Boolean(taskId) &&
    (boardItemAction?.type === "FILE_UPLOAD" ||
      submissions.length > 0 ||
      requestStatus != null);

  return (
    <>
      <TaskTitleField
        control={form.control}
        isFormDisabled={isFormDisabled}
        isEditingTitle={isEditingTitle}
        setIsEditingTitle={setIsEditingTitle}
        hasPersistedTask={hasPersistedTask}
        parentTask={parentTask}
        openTaskDetails={openTaskDetails}
        scheduleTextSave={scheduleTextSave}
        cancelPendingTextPersist={cancelPendingTextPersist}
        saveTitle={saveTitle}
      />

      <TaskStatusField
        control={form.control}
        isFormDisabled={isFormDisabled}
        statusOptions={statusOptions}
        saveStatus={saveStatus}
      />

      <TaskAssigneeField
        control={form.control}
        isFormDisabled={isFormDisabled}
        assigneeOptions={assigneeOptions}
        saveAssignees={saveAssignees}
      />

      <TaskDatesFields
        control={form.control}
        isFormDisabled={isFormDisabled}
        startAt={startAt}
        dueAt={dueAt}
        status={status}
        requestStatus={requestStatus}
        saveStartAt={saveStartAt}
        saveDueAt={saveDueAt}
      />

      {showSectionField ? (
        <TaskSectionField
          control={form.control}
          isFormDisabled={isFormDisabled}
          sectionSelectOptions={sectionSelectOptions}
          saveSectionId={saveSectionId}
        />
      ) : null}

      {!parentTask && taskId ? (
        <ActionField
          action={boardItemAction}
          disabled={isFormDisabled || isBusy || isBoardItemDisabled(status)}
          organizationSlug={organizationSlug}
          dataRoomId={dataRoomId}
          organizationId={organizationId}
          onConfigure={onConfigureAction}
        />
      ) : null}

      <TaskDescriptionField
        control={form.control}
        isFormDisabled={isFormDisabled}
        scheduleTextSave={scheduleTextSave}
        cancelPendingTextPersist={cancelPendingTextPersist}
        saveDescription={saveDescription}
      />

      <TaskCollapsibleSections
        taskId={taskId}
        disabled={isFormDisabled || isBusy || !hasPersistedTask}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        dataRoomId={dataRoomId}
        notifyTasksBoardChanged={notifyTasksBoardChanged}
        openSections={openSections}
        onOpenSectionsChange={onOpenSectionsChange}
        showSubmissions={showSubmissionReview}
        requestStatus={requestStatus}
        submissions={submissions}
        onSubmissionReviewed={onSubmissionReviewed}
      />
    </>
  );
}
