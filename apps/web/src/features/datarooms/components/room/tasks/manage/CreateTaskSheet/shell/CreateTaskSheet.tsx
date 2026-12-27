"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { CommentComposer } from "@hvelv/ui/components/commentComposer";
import { Form } from "@hvelv/ui/components/form";
import { ArchiveRestore } from "@hvelv/ui/components/icons";
import { ResizableSheetContent, Sheet } from "@hvelv/ui/components/sheet";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import { useAdvancedGate } from "@/features/billing";
import { TaskActivitySidebar } from "@/features/datarooms/components/room/tasks/detail/TaskActivitySidebar";
import {
  createTaskDefaultValues,
  createTaskSchema,
  type TaskValues,
} from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import { TaskDetailsFields } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet/fields/TaskDetailsFields";
import { useCreateTaskSheet } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheetProvider";
import { ActionConfigureDialog } from "@/features/datarooms/components/room/tasks/manage/task-actions/config";
import { useDebouncedPersist } from "@/features/datarooms/components/room/tasks/manage/useDebouncedPersist";
import {
  useLazyTaskPersist,
  type TaskPatch,
} from "@/features/datarooms/components/room/tasks/manage/useLazyTaskPersist";
import {
  boardStatusDropdownOptions,
  formValueToSectionId,
  taskAssigneeOptions,
  taskSectionOptions,
  type BoardTaskStatus,
  type TaskSectionSummary,
} from "@/features/datarooms/lib";
import { useMemberOptions, useOrgIdentity } from "@/features/organization";
import { restoreBoardItem } from "@/lib/actions/board";
import { invalidateRoomTasks } from "@/lib/query/invalidation";

import { CreateTaskSheetHeader } from "./CreateTaskSheetHeader";
import { useActions } from "./useActions";
import { useSession } from "./useSession";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  taskIdToEdit?: string | null | undefined;
  initialSectionId?: string | null | undefined;
  sections: TaskSectionSummary[];
  focusTitleOnNextOpenRef: RefObject<boolean>;
  readOnly?: boolean | undefined;
}

export function CreateTaskSheet({
  isOpen,
  onClose,
  onSuccess,
  dataRoomId,
  organizationId,
  organizationSlug,
  taskIdToEdit = null,
  initialSectionId = null,
  sections,
  focusTitleOnNextOpenRef,
  readOnly = false,
}: Props) {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const { openTaskDetails } = useCreateTaskSheet();
  const refreshTasksBoard = useCallback(() => {
    void invalidateRoomTasks(organizationSlug, dataRoomId);
  }, [dataRoomId, organizationSlug]);
  const notifyTasksBoardChanged = useCallback(() => {
    refreshTasksBoard();
    onSuccess?.();
  }, [onSuccess, refreshTasksBoard]);

  const formSchema = useMemo(() => createTaskSchema(translate), [translate]);

  const form = useForm<TaskValues>({
    resolver: zodResolver(formSchema) as Resolver<TaskValues>,
    defaultValues: createTaskDefaultValues,
    mode: "onChange",
    reValidateMode: "onChange",
  });

  const [taskId, setTaskId] = useState<string | null>(null);
  const taskIdRef = useRef<string | null>(null);
  const initialSectionIdRef = useRef(initialSectionId);

  const setTaskIdState = useCallback((id: string | null) => {
    taskIdRef.current = id;
    setTaskId(id);
  }, []);

  const { isSaving, persistPatch, resetPersistState } = useLazyTaskPersist({
    form,
    dataRoomId,
    organizationId,
    taskIdRef,
    setTaskId: setTaskIdState,
    initialSectionIdRef,
    onPersisted: notifyTasksBoardChanged,
    translate,
  });

  const session = useSession({
    isOpen,
    onClose,
    dataRoomId,
    organizationId,
    taskIdToEdit,
    initialSectionId,
    focusTitleOnNextOpenRef,
    form,
    resetPersistState,
    taskIdRef,
    initialSectionIdRef,
    setTaskIdState,
  });

  const isBusy = isSaving || session.isActionBusy;

  const statusOptions = useMemo(
    () => boardStatusDropdownOptions((message) => i18n._(message)),
    [i18n],
  );

  const { members } = useMemberOptions({
    organizationSlug,
    organizationId,
    dataRoomId,
    enabled: isOpen,
    all: true,
  });

  const sectionSelectOptions = useMemo(
    () => taskSectionOptions(sections, t`No section`),
    [sections, t],
  );

  const assigneeOptions = useMemo(
    () => taskAssigneeOptions(members),
    [members],
  );

  const startAt = useWatch({ control: form.control, name: "startAt" });
  const dueAt = useWatch({ control: form.control, name: "dueAt" });
  const status = useWatch({ control: form.control, name: "status" });

  const {
    schedule: scheduleTextSave,
    flushPending: flushPendingTextPersist,
    cancelPending: cancelPendingTextPersist,
  } = useDebouncedPersist((patch: Pick<TaskPatch, "title" | "description">) => {
    void persistPatch(patch);
  });

  const saveTitle = useCallback(
    (title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      void persistPatch({ title: trimmed });
    },
    [persistPatch],
  );

  const saveDescription = useCallback(
    (description: string) => {
      if (!taskIdRef.current && !description.trim()) return;
      void persistPatch({ description });
    },
    [persistPatch, taskIdRef],
  );

  const saveStatus = useCallback(
    (nextStatus: BoardTaskStatus) => {
      void persistPatch({ status: nextStatus });
    },
    [persistPatch],
  );

  const saveAssignees = useCallback(
    (assigneeIds: string[]) => {
      void persistPatch({ assigneeIds });
    },
    [persistPatch],
  );

  const saveStartAt = useCallback(
    (startAt: string | null) => {
      void persistPatch({ startAt });
    },
    [persistPatch],
  );

  const saveDueAt = useCallback(
    (dueAt: string | null) => {
      void persistPatch({ dueAt });
    },
    [persistPatch],
  );

  const saveSectionId = useCallback(
    (sectionFormValue: string) => {
      void persistPatch({
        sectionId: formValueToSectionId(sectionFormValue),
      });
    },
    [persistPatch],
  );

  // Closing must persist the pending text edit, then drain patches already
  // queued (blur commits) before reset clears them: closing must not
  // silently drop an edit.
  const handleSheetClose = useCallback(() => {
    flushPendingTextPersist();
    void (async () => {
      await persistPatch({});
      session.handleClose();
    })();
  }, [flushPendingTextPersist, persistPatch, session]);

  useEffect(() => {
    return () => {
      cancelPendingTextPersist();
    };
  }, [cancelPendingTextPersist]);

  // Close paths that bypass handleSheetClose (e.g. load failure) must not
  // leave a debounce that persists into the next sheet session.
  useEffect(() => {
    if (!isOpen) cancelPendingTextPersist();
  }, [isOpen, cancelPendingTextPersist]);

  const actions = useActions({
    taskId,
    taskIdRef,
    form,
    persistPatch,
    handleClose: handleSheetClose,
    notifyTasksBoardChanged,
    setIsActionBusy: session.setIsActionBusy,
    setBoardItemAction: session.setBoardItemAction,
    setConfigureActionType: session.setConfigureActionType,
    dataRoomId,
    organizationId,
    organizationSlug,
  });

  const [openSections, setOpenSections] = useState({
    submissions: true,
    subtasks: true,
    comments: true,
  });

  const { can } = useOrgIdentity();
  const canViewActivity = can("admin");
  // Task activity is the All-audit-log feed scoped to one task: same plan gate.
  const activityGate = useAdvancedGate(
    organizationSlug,
    "fullAuditLogs",
    canViewActivity,
  );
  const toggleActivity = () => session.setIsActivityOpen((open) => !open);

  const isArchivedTask = session.isArchivedTask;
  const setIsArchivedTask = session.setIsArchivedTask;
  const isLoadingExistingTask = Boolean(isOpen && taskIdToEdit && !taskId);
  const isFormDisabled = readOnly || isLoadingExistingTask || isArchivedTask;
  const hasPersistedTask = Boolean(taskId);

  const handleRestoreArchived = useCallback(() => {
    if (!taskId) return;
    void restoreBoardItem({ itemId: taskId, dataRoomId, organizationId }).then(
      (result) => {
        if (!result.success) {
          toast.error(t`Failed to restore task`, {
            description: result.error || t`An error occurred`,
          });
          return;
        }
        setIsArchivedTask(false);
        toast.success(t`Task restored`);
        notifyTasksBoardChanged();
      },
    );
  }, [
    dataRoomId,
    notifyTasksBoardChanged,
    organizationId,
    setIsArchivedTask,
    t,
    taskId,
  ]);

  return (
    <>
      <ConfirmAlertDialog
        open={actions.showDeleteDialog}
        onOpenChange={actions.setShowDeleteDialog}
        title={t`Delete task`}
        description={t`This task will be permanently deleted. This action cannot be undone.`}
        onConfirm={() => void actions.handleDelete()}
        confirmLabel={t`Delete`}
        destructive
      />

      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) handleSheetClose();
        }}
      >
        <ResizableSheetContent
          storageKey="create-task-sheet-width"
          defaultWidth={512}
          minWidth={400}
          className="flex w-full flex-col gap-0"
        >
          <CreateTaskSheetHeader
            isFormDisabled={isFormDisabled}
            hasPersistedTask={hasPersistedTask}
            isBusy={isBusy}
            isCompleting={actions.isCompleting}
            status={status}
            isArchivedTask={isArchivedTask}
            showActivity={canViewActivity}
            isActivityOpen={session.isActivityOpen}
            isActivityDisabled={!hasPersistedTask || !activityGate.dataReady}
            activityDisabledTooltip={
              !hasPersistedTask
                ? t`Save the task to see its activity`
                : !activityGate.dataReady
                  ? t`Checking your plan…`
                  : undefined
            }
            onToggleActivity={() => activityGate.guard(toggleActivity)}
            onCompleteTask={() => void actions.handleCompleteTask()}
            onDuplicate={() => void actions.handleDuplicate()}
            onDeleteRequest={actions.handleDeleteRequest}
          />

          <Form {...form}>
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-2">
                {isArchivedTask ? (
                  <div className="bg-muted/60 flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                    <p className="text-muted-foreground text-sm">
                      <Trans>This task is archived.</Trans>
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 shrink-0 gap-1 text-xs"
                      onClick={handleRestoreArchived}
                      text={t`Restore`}
                      icon={<ArchiveRestore className="size-3.5" />}
                    />
                  </div>
                ) : null}
                <TaskDetailsFields
                  form={form}
                  isFormDisabled={isFormDisabled}
                  hasPersistedTask={hasPersistedTask}
                  taskId={taskId}
                  isEditingTitle={session.isEditingTitle}
                  setIsEditingTitle={session.setIsEditingTitle}
                  parentTask={session.parentTask}
                  openTaskDetails={openTaskDetails}
                  statusOptions={statusOptions}
                  assigneeOptions={assigneeOptions}
                  sectionSelectOptions={sectionSelectOptions}
                  showSectionField={!session.parentTask && sections.length > 0}
                  startAt={startAt}
                  dueAt={dueAt}
                  status={status}
                  boardItemAction={session.boardItemAction}
                  isBusy={isBusy}
                  onConfigureAction={session.setConfigureActionType}
                  organizationSlug={organizationSlug}
                  dataRoomId={dataRoomId}
                  organizationId={organizationId}
                  notifyTasksBoardChanged={notifyTasksBoardChanged}
                  openSections={openSections}
                  onOpenSectionsChange={setOpenSections}
                  saveTitle={saveTitle}
                  saveDescription={saveDescription}
                  saveStatus={saveStatus}
                  saveAssignees={saveAssignees}
                  saveStartAt={saveStartAt}
                  saveDueAt={saveDueAt}
                  saveSectionId={saveSectionId}
                  scheduleTextSave={scheduleTextSave}
                  cancelPendingTextPersist={cancelPendingTextPersist}
                  requestStatus={session.requestStatus}
                  submissions={session.submissions}
                  onSubmissionReviewed={(outcome) => {
                    session.setRequestStatus(outcome.requestStatus);
                    session.setSubmissions(outcome.submissions);
                    if (outcome.requestStatus === "APPROVED") {
                      form.setValue("status", "COMPLETE", {
                        shouldDirty: false,
                      });
                    } else if (outcome.requestStatus === "WAIVED") {
                      form.setValue("status", "CANCELLED", {
                        shouldDirty: false,
                      });
                    }
                    notifyTasksBoardChanged();
                  }}
                />
              </div>
            </div>
          </Form>

          <CommentComposer
            key={taskId ?? "new-task"}
            disabled={isFormDisabled || isBusy}
            isSubmitting={actions.isSubmittingComment}
            placeholder={t`Write a comment…`}
            submitAriaLabel={t`Send comment`}
            onSubmit={actions.submitComment}
            className="shrink-0"
          />
        </ResizableSheetContent>
      </Sheet>

      {taskId && session.configureActionType ? (
        <ActionConfigureDialog
          type={session.configureActionType}
          open
          onOpenChange={(open) => {
            if (!open) session.setConfigureActionType(null);
          }}
          organizationSlug={organizationSlug}
          itemId={taskId}
          dataRoomId={dataRoomId}
          organizationId={organizationId}
          currentAction={session.boardItemAction}
          onSaved={actions.handleBoardItemActionSaved}
          onDeleted={actions.handleRemoveBoardItemAction}
        />
      ) : null}

      {taskId ? (
        <Sheet
          open={session.isActivityOpen}
          onOpenChange={(open) => {
            if (!open) session.setIsActivityOpen(false);
          }}
        >
          <ResizableSheetContent
            id="task-activity-sidebar"
            storageKey="task-activity-sheet-width"
            defaultWidth={480}
            minWidth={360}
            className="flex w-full flex-col gap-0"
          >
            <TaskActivitySidebar
              taskId={taskId}
              dataroomId={dataRoomId}
              organizationSlug={organizationSlug}
              since={session.taskCreatedAt ?? undefined}
            />
          </ResizableSheetContent>
        </Sheet>
      ) : null}

      {activityGate.LimitDialog}
    </>
  );
}
