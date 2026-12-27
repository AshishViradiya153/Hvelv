"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  createTaskDefaultValues,
  type TaskValues,
} from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import { sectionIdToFormValue } from "@/features/datarooms/lib";
import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import type {
  BoardItemActionType,
  BoardItemRequestStatus,
} from "@/features/datarooms/schemas/board";
import {
  getBoardItem,
  type BoardItemSubmissionSummary,
} from "@/lib/actions/board";
import { apiQueryOptions } from "@/lib/query/options";

interface SessionOptions {
  isOpen: boolean;
  onClose: () => void;
  dataRoomId: string;
  organizationId: string;
  taskIdToEdit: string | null;
  initialSectionId: string | null;
  focusTitleOnNextOpenRef: RefObject<boolean>;
  form: UseFormReturn<TaskValues>;
  resetPersistState: () => void;
  taskIdRef: RefObject<string | null>;
  initialSectionIdRef: RefObject<string | null | undefined>;
  setTaskIdState: (id: string | null) => void;
}

export function useSession({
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
}: SessionOptions) {
  const { t } = useLingui();
  const createSessionReadyRef = useRef(false);
  const [isActionBusy, setIsActionBusy] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [parentTask, setParentTask] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [isArchivedTask, setIsArchivedTask] = useState(false);
  const [taskCreatedAt, setTaskCreatedAt] = useState<string | null>(null);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [boardItemAction, setBoardItemAction] =
    useState<BoardItemAction | null>(null);
  const [submissions, setSubmissions] = useState<BoardItemSubmissionSummary[]>(
    [],
  );
  const [requestStatus, setRequestStatus] =
    useState<BoardItemRequestStatus | null>(null);
  const [configureActionType, setConfigureActionType] =
    useState<BoardItemActionType | null>(null);

  useEffect(() => {
    initialSectionIdRef.current = initialSectionId;
  }, [initialSectionId, initialSectionIdRef]);

  const resetSheetState = useCallback(() => {
    taskIdRef.current = null;
    resetPersistState();
    setTaskIdState(null);
    setIsActionBusy(false);
    setIsEditingTitle(false);
    setParentTask(null);
    setIsArchivedTask(false);
    setTaskCreatedAt(null);
    setIsActivityOpen(false);
    setBoardItemAction(null);
    setSubmissions([]);
    setRequestStatus(null);
    setConfigureActionType(null);
    form.reset(createTaskDefaultValues);
  }, [form, resetPersistState, setTaskIdState, taskIdRef]);

  const clearPendingTitleFocus = useCallback(() => {
    focusTitleOnNextOpenRef.current = false;
  }, [focusTitleOnNextOpenRef]);

  const applyPendingTitleFocus = useCallback(() => {
    if (!focusTitleOnNextOpenRef.current) return;
    focusTitleOnNextOpenRef.current = false;
    setIsEditingTitle(true);
  }, [focusTitleOnNextOpenRef]);

  const handleClose = useCallback(() => {
    clearPendingTitleFocus();
    resetSheetState();
    onClose();
  }, [clearPendingTitleFocus, onClose, resetSheetState]);

  useEffect(() => {
    if (!isOpen) {
      createSessionReadyRef.current = false;
      return;
    }
    if (taskIdToEdit) {
      createSessionReadyRef.current = false;
      return;
    }
    if (createSessionReadyRef.current) return;

    createSessionReadyRef.current = true;
    resetSheetState();
    form.reset({
      ...createTaskDefaultValues,
      sectionId: sectionIdToFormValue(initialSectionId),
    });
    applyPendingTitleFocus();
  }, [
    applyPendingTitleFocus,
    form,
    initialSectionId,
    isOpen,
    resetSheetState,
    taskIdToEdit,
  ]);

  const sessionKey = `${isOpen}|${taskIdToEdit ?? ""}`;
  const [prevSessionKey, setPrevSessionKey] = useState(sessionKey);
  if (sessionKey !== prevSessionKey) {
    setPrevSessionKey(sessionKey);
    if (isOpen && taskIdToEdit) {
      setIsActionBusy(false);
      setIsEditingTitle(false);
      setParentTask(null);
      setIsArchivedTask(false);
      setTaskCreatedAt(null);
      setIsActivityOpen(false);
      setBoardItemAction(null);
      setSubmissions([]);
      setRequestStatus(null);
      setConfigureActionType(null);
    }
  }

  const taskQuery = useQuery({
    ...apiQueryOptions(
      taskIdToEdit
        ? orgDataKey(
            `/api/v1/datarooms/${dataRoomId}/tasks/board-item/${taskIdToEdit}`,
            undefined,
            organizationId,
          )
        : null,
      "board-item/detail",
      async () => {
        const result = await getBoardItem({
          itemId: taskIdToEdit ?? "",
          dataRoomId,
          organizationId,
        });
        if (!result.success) {
          throw new Error(result.error);
        }
        return result.data;
      },
    ),
    enabled: isOpen && Boolean(taskIdToEdit),
    retry: false,
  });

  // Clear persist identity synchronously when the edit target changes
  // (before hydration below applies the loaded task).
  useEffect(() => {
    if (!isOpen || !taskIdToEdit) return;
    taskIdRef.current = null;
    resetPersistState();
    setTaskIdState(null);
  }, [isOpen, taskIdToEdit, taskIdRef, resetPersistState, setTaskIdState]);

  // Hydrate once per (open-session, task, snapshot): reopening the same
  // task re-hydrates from cache; a refetch re-hydrates from fresh data.
  const openSessionRef = useRef(0);
  useEffect(() => {
    if (isOpen) openSessionRef.current += 1;
  }, [isOpen]);
  const hydratedTokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen || !taskIdToEdit || !taskQuery.data) return;
    const token = `${openSessionRef.current}:${taskIdToEdit}@${taskQuery.dataUpdatedAt}`;
    if (hydratedTokenRef.current === token) return;
    hydratedTokenRef.current = token;
    const data = taskQuery.data;
    setParentTask(data.parentTask);
    setIsArchivedTask(data.archivedAt !== null);
    setTaskCreatedAt(data.createdAt);
    setBoardItemAction(data.action);
    setSubmissions(data.submissions);
    setRequestStatus(data.requestStatus);
    setTaskIdState(data.id);
    form.reset({
      ...createTaskDefaultValues,
      title: data.title,
      description: data.description ?? "",
      status: data.status,
      assigneeIds: data.assigneeIds,
      startAt: data.startAt ?? undefined,
      dueAt: data.dueAt ?? undefined,
      sectionId: sectionIdToFormValue(data.sectionId),
    });
  }, [
    isOpen,
    taskIdToEdit,
    taskQuery.data,
    taskQuery.dataUpdatedAt,
    form,
    setTaskIdState,
  ]);

  const shownLoadErrorRef = useRef<unknown>(null);
  useEffect(() => {
    if (!taskQuery.error || shownLoadErrorRef.current === taskQuery.error)
      return;
    shownLoadErrorRef.current = taskQuery.error;
    const message =
      taskQuery.error instanceof Error ? taskQuery.error.message : "";
    clearPendingTitleFocus();
    toast.error(t`Failed to load task`, {
      description: message || t`An error occurred`,
    });
    handleClose();
  }, [taskQuery.error, clearPendingTitleFocus, handleClose, t]);

  return {
    isActionBusy,
    setIsActionBusy,
    isEditingTitle,
    setIsEditingTitle,
    parentTask,
    isArchivedTask,
    setIsArchivedTask,
    taskCreatedAt,
    isActivityOpen,
    setIsActivityOpen,
    boardItemAction,
    setBoardItemAction,
    submissions,
    setSubmissions,
    requestStatus,
    setRequestStatus,
    configureActionType,
    setConfigureActionType,
    handleClose,
  };
}
