"use client";

import { useCallback, useRef, useState, type RefObject } from "react";
import { msg } from "@lingui/core/macro";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formValueToSectionId } from "@/features/datarooms/lib";
import { createBoardItem, updateBoardItem } from "@/lib/actions/board";
import { createActionKey } from "@/lib/query/mutations";

import type { TaskValues } from "./CreateTaskSheet.schema";

export type TaskPatch = Partial<
  Pick<TaskValues, "title" | "description" | "status" | "assigneeIds">
> & {
  startAt?: string | null | undefined;
  dueAt?: string | null | undefined;
  sectionId?: string | null | undefined;
};

const untitledTask = msg`Untitled task`;
const failedCreate = msg`Failed to create task`;
const failedSave = msg`Failed to save task`;
const anErrorOccurred = msg`An error occurred`;
const unexpectedError = msg`An unexpected error occurred`;

function mergeTaskPatch(base: TaskPatch, next: TaskPatch): TaskPatch {
  const merged: TaskPatch = { ...base };
  if (next.title !== undefined) merged.title = next.title;
  if (next.description !== undefined) merged.description = next.description;
  if (next.status !== undefined) merged.status = next.status;
  if (next.assigneeIds !== undefined) merged.assigneeIds = next.assigneeIds;
  if (next.startAt !== undefined) merged.startAt = next.startAt;
  if (next.dueAt !== undefined) merged.dueAt = next.dueAt;
  if (next.sectionId !== undefined) merged.sectionId = next.sectionId;
  return merged;
}

function hasPatchKeys(patch: TaskPatch): boolean {
  return (
    patch.title !== undefined ||
    patch.description !== undefined ||
    patch.status !== undefined ||
    patch.assigneeIds !== undefined ||
    patch.startAt !== undefined ||
    patch.dueAt !== undefined ||
    patch.sectionId !== undefined
  );
}

function isMeaningfulCreatePatch(
  patch: TaskPatch,
  initialSectionId: string | null | undefined,
): boolean {
  if (patch.title !== undefined && patch.title.trim().length > 0) return true;
  if (patch.description !== undefined && patch.description.trim().length > 0) {
    return true;
  }
  if (patch.status !== undefined && patch.status !== "OPEN") return true;
  if (patch.assigneeIds !== undefined && patch.assigneeIds.length > 0) {
    return true;
  }
  if (patch.startAt) return true;
  if (patch.dueAt) return true;
  if (patch.sectionId !== undefined) {
    const next = patch.sectionId ?? null;
    const initial = initialSectionId ?? null;
    if (next !== initial) return true;
  }
  return false;
}

function takePendingPatch(pendingRef: RefObject<TaskPatch>): TaskPatch {
  const batch = pendingRef.current;
  pendingRef.current = {};
  return batch;
}

export function useLazyTaskPersist({
  form,
  dataRoomId,
  organizationId,
  taskIdRef,
  setTaskId,
  initialSectionIdRef,
  onPersisted,
  translate,
}: {
  form: UseFormReturn<TaskValues>;
  dataRoomId: string;
  organizationId: string;
  taskIdRef: RefObject<string | null>;
  setTaskId: (id: string | null) => void;
  initialSectionIdRef: RefObject<string | null | undefined>;
  onPersisted: () => void;
  translate: MsgTr;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const pendingPatchRef = useRef<TaskPatch>({});
  const chainRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const saveDepthRef = useRef(0);
  const generationRef = useRef(0);
  const createKeyRef = useRef(createActionKey());
  const createSignatureRef = useRef<string | null>(null);

  const resetPersistState = useCallback(() => {
    generationRef.current += 1;
    createKeyRef.current = createActionKey();
    createSignatureRef.current = null;
    pendingPatchRef.current = {};
    saveDepthRef.current = 0;
    setIsSaving(false);
  }, []);

  const beginSaving = useCallback((generation: number) => {
    if (generation !== generationRef.current) return;
    saveDepthRef.current += 1;
    if (saveDepthRef.current === 1) setIsSaving(true);
  }, []);

  const endSaving = useCallback((generation: number) => {
    if (generation !== generationRef.current) return;
    saveDepthRef.current = Math.max(0, saveDepthRef.current - 1);
    if (saveDepthRef.current === 0) setIsSaving(false);
  }, []);

  const createFromBatch = useCallback(
    async (batch: TaskPatch, generation: number): Promise<string | null> => {
      const values = form.getValues();
      const title =
        (batch.title ?? values.title).trim() || translate(untitledTask);
      const description =
        batch.description !== undefined
          ? batch.description.trim() || undefined
          : values.description?.trim() || undefined;
      const status = batch.status ?? values.status;
      const assigneeIds = batch.assigneeIds ?? values.assigneeIds;
      const startAt =
        batch.startAt !== undefined
          ? batch.startAt || null
          : values.startAt || null;
      const dueAt =
        batch.dueAt !== undefined ? batch.dueAt || null : values.dueAt || null;
      const sectionId =
        batch.sectionId !== undefined
          ? batch.sectionId
          : formValueToSectionId(values.sectionId);

      const signature = JSON.stringify([
        title,
        description ?? null,
        status,
        assigneeIds,
        startAt,
        dueAt,
        sectionId ?? null,
        dataRoomId,
        organizationId,
      ]);
      if (createSignatureRef.current !== signature) {
        createSignatureRef.current = signature;
        createKeyRef.current = createActionKey();
      }
      const keyUsed = createKeyRef.current;

      try {
        const result = await createBoardItem({
          title,
          description,
          status,
          assigneeIds,
          startAt,
          dueAt,
          sectionId: sectionId ?? undefined,
          dataRoomId,
          organizationId,
          // Per-intent key: a lost response retries as a replay, not a
          // duplicate task. Rotated on payload change, success, reset.
          idempotencyKey: keyUsed,
        });

        if (!result.success) {
          if (generation === generationRef.current) {
            toast.error(translate(failedCreate), {
              description: result.error || translate(anErrorOccurred),
            });
          }
          return null;
        }

        if (createKeyRef.current === keyUsed) {
          createKeyRef.current = createActionKey();
          createSignatureRef.current = null;
        }
        // The task exists server-side either way (refresh the board), but
        // a stale completion must not claim taskId/form in the new session.
        if (generation !== generationRef.current) {
          onPersisted();
          return null;
        }
        taskIdRef.current = result.data.id;
        setTaskId(result.data.id);
        if (!(batch.title ?? values.title).trim()) {
          form.setValue("title", title, { shouldDirty: false });
        }
        onPersisted();
        return result.data.id;
      } catch (error) {
        console.error("Error creating task:", error);
        if (generation === generationRef.current) {
          toast.error(translate(failedCreate), {
            description:
              error instanceof Error
                ? error.message
                : translate(unexpectedError),
          });
        }
        return null;
      }
    },
    [
      dataRoomId,
      form,
      onPersisted,
      organizationId,
      setTaskId,
      translate,
      taskIdRef,
    ],
  );

  const updateFromBatch = useCallback(
    async (
      itemId: string,
      batch: TaskPatch,
      generation: number,
    ): Promise<boolean> => {
      const normalized: TaskPatch = { ...batch };
      if (normalized.title !== undefined) {
        const trimmed = normalized.title.trim();
        if (!trimmed) {
          delete normalized.title;
        } else {
          normalized.title = trimmed;
        }
      }

      if (!hasPatchKeys(normalized)) return true;

      try {
        const result = await updateBoardItem({
          itemId,
          dataRoomId,
          organizationId,
          title: normalized.title,
          description:
            normalized.description === undefined
              ? undefined
              : normalized.description.trim() || null,
          status: normalized.status,
          assigneeIds: normalized.assigneeIds,
          startAt:
            normalized.startAt === undefined
              ? undefined
              : normalized.startAt || null,
          dueAt:
            normalized.dueAt === undefined
              ? undefined
              : normalized.dueAt || null,
          sectionId:
            normalized.sectionId === undefined
              ? undefined
              : normalized.sectionId,
        });

        if (!result.success) {
          if (generation === generationRef.current) {
            toast.error(translate(failedSave), {
              description: result.error || translate(anErrorOccurred),
            });
          }
          return false;
        }

        onPersisted();
        return true;
      } catch (error) {
        console.error("Error saving task:", error);
        if (generation === generationRef.current) {
          toast.error(translate(failedSave), {
            description:
              error instanceof Error
                ? error.message
                : translate(unexpectedError),
          });
        }
        return false;
      }
    },
    [dataRoomId, onPersisted, organizationId, translate],
  );

  const writeBatch = useCallback(
    async (batch: TaskPatch, generation: number): Promise<boolean> => {
      if (!hasPatchKeys(batch)) return true;

      if (!taskIdRef.current) {
        if (!isMeaningfulCreatePatch(batch, initialSectionIdRef.current)) {
          return true;
        }
        const createdId = await createFromBatch(batch, generation);
        return Boolean(createdId);
      }

      return updateFromBatch(taskIdRef.current, batch, generation);
    },
    [createFromBatch, initialSectionIdRef, taskIdRef, updateFromBatch],
  );

  const drainPending = useCallback(
    async (generation: number): Promise<boolean> => {
      beginSaving(generation);
      try {
        while (
          generation === generationRef.current &&
          hasPatchKeys(pendingPatchRef.current)
        ) {
          const batch = takePendingPatch(pendingPatchRef);
          const ok = await writeBatch(batch, generation);
          if (!ok) {
            if (generation === generationRef.current) {
              pendingPatchRef.current = mergeTaskPatch(
                batch,
                pendingPatchRef.current,
              );
            }
            return false;
          }
        }
        return true;
      } finally {
        endSaving(generation);
      }
    },
    [beginSaving, endSaving, writeBatch],
  );

  const persistPatch = useCallback(
    (patch: TaskPatch): Promise<boolean> => {
      pendingPatchRef.current = mergeTaskPatch(pendingPatchRef.current, patch);

      // Serialize writers; each link drains whatever is pending at its turn
      // (and re-drains patches that arrived mid-flight via the while-loop).
      const generation = generationRef.current;
      const drain = () => drainPending(generation);
      const chain = chainRef.current;
      const run = chain.then(drain, drain);
      chainRef.current = run.then(
        () => true,
        () => false,
      );
      return run;
    },
    [drainPending],
  );

  return {
    isSaving,
    persistPatch,
    resetPersistState,
  };
}
