"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { useApprovePromptState } from "@/components/link/useExternalDocSubmit";
import { useRoomCapGate } from "@/features/billing";
import { useDestinationPicker } from "@/features/datarooms/hooks/rooms/useDestinationPicker";
import useRooms from "@/features/datarooms/hooks/rooms/useRooms";
import {
  buildApproveDocs,
  mutateAfterContentChange,
  tryOpenApprovePrompt,
} from "@/features/datarooms/shared/approveEachPrompt.ts";
import { createRoom } from "@/lib/actions/room";
import { invalidateOrgRooms } from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";

export interface RoomItemsTransferResult {
  errors: string[];
  anySucceeded: boolean;
  promptDocumentIds?: string[] | undefined;
  promptDocuments?:
    | Array<{
        id: string;
        name: string;
        contentType: string | null;
      }>
    | undefined;
}

interface UseRoomItemsDialogOptions {
  organizationId: string;
  organizationSlug: string;
  /** useRooms args; Transfer scopes by organizationId, Add stays slug-only. */
  roomsQuery: { organizationSlug: string; organizationId?: string | undefined };
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
}

/** Shared destination-dialog state/logic for AddToRoom and TransferToRoom. */
export function useRoomItemsDialog({
  organizationId,
  organizationSlug,
  roomsQuery,
  onClose,
  onSuccess,
}: UseRoomItemsDialogOptions) {
  const { t } = useLingui();
  const router = useRouter();
  const [selectedDataroomId, setSelectedDataroomId] = useState<string>("");
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newDataroomName, setNewDataroomName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const destination = useDestinationPicker();
  const [error, setError] = useState<string | null>(null);
  const approve = useApprovePromptState();
  const createdRoomsRef = useRef(new Map<string, string>());
  const createRoomKeyRef = useRef<string | null>(null);
  const createRoomSignatureRef = useRef<string | null>(null);
  const submitGenerationRef = useRef(0);

  const { datarooms, isPending: isDataroomsPending } = useRooms(roomsQuery);
  const roomCap = useRoomCapGate({ organizationSlug });

  const resetFormState = () => {
    createdRoomsRef.current = new Map();
    createRoomKeyRef.current = null;
    createRoomSignatureRef.current = null;
    submitGenerationRef.current += 1;
    setSelectedDataroomId("");
    setIsCreatingNew(false);
    setNewDataroomName("");
    destination.resetDestination();
    setError(null);
    setIsSubmitting(false);
    approve.handleApproveSheetClose("applied");
  };

  const handleDialogOpenChange = (open: boolean) => {
    if (!open && isSubmitting) return;
    if (!open) {
      if (approve.newFilePermsOpen) {
        return;
      }
      resetFormState();
      onClose();
    }
  };

  /** Resolve the target room, creating it when requested. Sets the dialog
   * error and returns null when the caller must abort the submit. */
  const resolveTargetRoomId = async (): Promise<string | null> => {
    let targetDataroomId = selectedDataroomId;

    if (isCreatingNew) {
      if (!newDataroomName.trim()) {
        setError(t`Dataroom name is required`);
        return null;
      }

      const trimmedName = newDataroomName.trim();

      const existingRoomId = createdRoomsRef.current.get(trimmedName);
      if (existingRoomId) {
        // Retry after a partial failure: reuse the room already created
        // under this name instead of creating a second empty one.
        targetDataroomId = existingRoomId;
      } else {
        if (!roomCap.dataReady) return null;
        if (roomCap.atCapacity) {
          roomCap.showLimit();
          return null;
        }

        if (createRoomSignatureRef.current !== trimmedName) {
          createRoomSignatureRef.current = trimmedName;
          createRoomKeyRef.current = createActionKey();
        }
        const submitGeneration = submitGenerationRef.current;
        const createResult = await createRoom({
          name: trimmedName,
          organizationId,
          idempotencyKey: createRoomKeyRef.current ?? undefined,
        });

        if (!createResult.success) {
          setError(createResult.error || t`Failed to create dataroom`);
          return null;
        }
        // Cache before the generation guard: the room exists server-side
        // even if this submit was superseded — a retry must reuse it
        // instead of creating a second room under the same name.
        createdRoomsRef.current.set(trimmedName, createResult.data.id);
        if (submitGenerationRef.current !== submitGeneration) return null;

        createRoomKeyRef.current = null;
        targetDataroomId = createResult.data.id || "";
        await invalidateOrgRooms(organizationSlug);
      }
    }

    if (!targetDataroomId) {
      setError(t`Please select or create a dataroom`);
      return null;
    }
    return targetDataroomId;
  };

  /** Post-transfer tail: partial/total failure toasts, approve prompt,
   * success toast (caller-supplied), close-or-defer. */
  const finishTransfer = async (args: {
    targetDataroomId: string;
    result: RoomItemsTransferResult;
    documentsList: Array<{ id: string; name: string }>;
    partialDescription: string;
    failureDescription: string;
    logLabel: string;
    sourceRoomId?: string | undefined;
    successToast: () => void;
  }): Promise<void> => {
    const { targetDataroomId, result } = args;
    const { errors } = result;
    if (!result.anySucceeded) {
      const message = errors.join(" ");
      setError(message);
      toast.error(message);
      return;
    }

    if (errors.length > 0) {
      const message = errors.join(" ");
      setError(message);
      toast.error(message, {
        description: args.partialDescription,
        action: {
          label: t`Open`,
          onClick: () =>
            router.push(roomUrlBySlug(organizationSlug, targetDataroomId)),
        },
      });
    }

    const directAddNameById = new Map(
      args.documentsList.map((d) => [d.id, d.name] as const),
    );
    const promptDocuments = buildApproveDocs(
      {
        documentIdsFromDirectAdd: result.promptDocumentIds,
        directAddNameById,
        documentsFromFolderAdd: result.promptDocuments,
      },
      t,
    );

    await mutateAfterContentChange(
      organizationSlug,
      targetDataroomId,
      args.sourceRoomId ? { sourceRoomId: args.sourceRoomId } : undefined,
    );

    onSuccess?.();

    const promptResult = await tryOpenApprovePrompt({
      organizationId,
      dataRoomId: targetDataroomId,
      documents: promptDocuments,
      failureDescription: args.failureDescription,
      logLabel: args.logLabel,
      translate: t,
    });

    if (promptResult.shouldDeferParentClose) {
      approve.openPrompt(promptResult);
    }

    if (errors.length === 0) {
      args.successToast();
    }

    if (!promptResult.shouldDeferParentClose) {
      resetFormState();
      onClose();
    }
  };

  return {
    selectedDataroomId,
    setSelectedDataroomId,
    isCreatingNew,
    setIsCreatingNew,
    newDataroomName,
    setNewDataroomName,
    isSubmitting,
    setIsSubmitting,
    error,
    setError,
    destination,
    newFilePermsOpen: approve.newFilePermsOpen,
    pendingPermDocs: approve.pendingPermDocs,
    newFilePermissionsLinks: approve.newFilePermissionsLinks,
    promptRoomId: approve.promptRoomId,
    handleApproveSheetClose: approve.handleApproveSheetClose,
    datarooms,
    isDataroomsPending,
    roomCap,
    resetFormState,
    handleDialogOpenChange,
    resolveTargetRoomId,
    finishTransfer,
  };
}
