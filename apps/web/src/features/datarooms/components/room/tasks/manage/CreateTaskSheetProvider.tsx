"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useAdvancedGate, type AdvancedGate } from "@/features/billing";
import { useRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";
import useTasksSummary from "@/features/datarooms/hooks/tasks/useTasksSummary";
import type { TaskSectionSummary } from "@/features/datarooms/lib";
import { invalidateRoomTasks } from "@/lib/query/invalidation";

import { CreateTaskSheet } from "./CreateTaskSheet/shell/CreateTaskSheet";
import { ManageTaskSectionDialog } from "./ManageTaskSectionDialog";

type SectionDialogMode =
  { kind: "create" } | { kind: "edit"; section: TaskSectionSummary } | null;

interface CreateTaskSheetContextValue {
  openCreateTaskSheet: (sectionId?: string | null) => void;
  openTaskDetails: (taskId: string) => void;
  openCreateSection: () => void;
  openEditSection: (section: TaskSectionSummary) => void;
  tasksGate: AdvancedGate;
}

const CreateTaskSheetContext =
  createContext<CreateTaskSheetContextValue | null>(null);

export function useCreateTaskSheet() {
  const context = useContext(CreateTaskSheetContext);
  if (!context) {
    throw new Error(
      "useCreateTaskSheet must be used within CreateTaskSheetProvider",
    );
  }
  return context;
}

interface TaskSheetProviderProps {
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  onSuccess?: (() => void) | undefined;
  children: ReactNode;
}

export function CreateTaskSheetProvider({
  dataRoomId,
  organizationId,
  organizationSlug,
  onSuccess,
  children,
}: TaskSheetProviderProps) {
  const readOnly = useRoomReadOnly();
  const tasksGate = useAdvancedGate(organizationSlug, "tasks");
  const [isOpen, setIsOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [createForSectionId, setCreateForSectionId] = useState<string | null>(
    null,
  );
  const [sectionDialogMode, setSectionDialogMode] =
    useState<SectionDialogMode>(null);
  const focusTitleOnNextOpenRef = useRef(false);

  const refreshTasksBoard = useCallback(() => {
    void invalidateRoomTasks(organizationSlug, dataRoomId);
    onSuccess?.();
  }, [dataRoomId, onSuccess, organizationSlug]);

  const { sections: sectionOptions } = useTasksSummary({
    organizationSlug,
    organizationId,
    dataroomId: dataRoomId,
    taskFilter: "all",
    enabled: isOpen,
  });

  const openCreateTaskSheet = useCallback(
    (sectionId?: string | null) => {
      if (readOnly) return;
      focusTitleOnNextOpenRef.current = true;
      setCreateForSectionId(sectionId ?? null);
      setActiveTaskId(null);
      setIsOpen(true);
    },
    [readOnly],
  );

  const openTaskDetails = useCallback((taskId: string) => {
    focusTitleOnNextOpenRef.current = false;
    setCreateForSectionId(null);
    setActiveTaskId(taskId);
    setIsOpen(true);
  }, []);

  const openCreateSection = useCallback(() => {
    if (readOnly) return;
    setSectionDialogMode({ kind: "create" });
  }, [readOnly]);

  const openEditSection = useCallback(
    (section: TaskSectionSummary) => {
      if (readOnly) return;
      setSectionDialogMode({ kind: "edit", section });
    },
    [readOnly],
  );

  const handleSheetClose = useCallback(() => {
    setIsOpen(false);
    setActiveTaskId(null);
    setCreateForSectionId(null);
  }, []);

  const value = useMemo(
    () => ({
      openCreateTaskSheet,
      openTaskDetails,
      openCreateSection,
      openEditSection,
      tasksGate,
    }),
    [
      openCreateTaskSheet,
      openTaskDetails,
      openCreateSection,
      openEditSection,
      tasksGate,
    ],
  );

  return (
    <CreateTaskSheetContext.Provider value={value}>
      {children}
      {tasksGate.LimitDialog}
      <CreateTaskSheet
        isOpen={isOpen}
        onClose={handleSheetClose}
        initialSectionId={createForSectionId}
        dataRoomId={dataRoomId}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        onSuccess={onSuccess}
        taskIdToEdit={activeTaskId}
        focusTitleOnNextOpenRef={focusTitleOnNextOpenRef}
        sections={sectionOptions}
        readOnly={readOnly}
      />
      <ManageTaskSectionDialog
        isOpen={sectionDialogMode != null}
        mode={sectionDialogMode}
        onClose={() => setSectionDialogMode(null)}
        dataRoomId={dataRoomId}
        organizationId={organizationId}
        onSuccess={refreshTasksBoard}
      />
    </CreateTaskSheetContext.Provider>
  );
}
