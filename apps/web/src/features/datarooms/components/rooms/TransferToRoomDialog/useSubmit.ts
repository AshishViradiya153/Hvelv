"use client";

import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  transferRoomDocs,
  transferRoomFolders,
} from "@/lib/actions/transferRoom";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";

import { useRoomItemsDialog } from "../useRoomItemsDialog";

export type TransferRoomMode = "copy" | "move";

interface TransferOptions {
  onClose: () => void;
  organizationId: string;
  organizationSlug: string;
  sourceDataRoomId: string;
  mode: TransferRoomMode;
  items: {
    folders?:
      | Array<{
          id: string;
          name: string;
          documentsCount?: number | undefined;
          foldersCount?: number | undefined;
        }>
      | undefined;
    documents?: Array<{ id: string; name: string }> | undefined;
  };
  onSuccess?: (() => void) | undefined;
}

export function useSubmit({
  onClose,
  organizationId,
  organizationSlug,
  sourceDataRoomId,
  mode,
  items,
  onSuccess,
}: TransferOptions) {
  const { t } = useLingui();
  const router = useRouter();
  const ctl = useRoomItemsDialog({
    organizationId,
    organizationSlug,
    roomsQuery: { organizationSlug, organizationId },
    onClose,
    onSuccess,
  });

  const otherDatarooms = ctl.datarooms.filter((d) => d.id !== sourceDataRoomId);

  const foldersList = items.folders || [];
  const documentsList = items.documents || [];
  const totalFolders = foldersList.length;
  const totalDocuments = documentsList.length;

  const handleSubmit = async () => {
    ctl.setError(null);
    ctl.setIsSubmitting(true);

    try {
      if (totalDocuments === 0 && totalFolders === 0) {
        ctl.setError(t`No items to transfer`);
        return;
      }

      const targetDataroomId = await ctl.resolveTargetRoomId();
      if (!targetDataroomId) return;

      const errors: string[] = [];
      let anySucceeded = false;
      let documentTransfer:
        | {
            promptDocumentIds: string[];
            addedCount?: number | undefined;
          }
        | undefined;
      let folderTransfer:
        | {
            promptDocuments: Array<{
              id: string;
              name: string;
              contentType: string | null;
            }>;
          }
        | undefined;

      if (totalDocuments > 0) {
        const docResult = await transferRoomDocs({
          sourceDataRoomId,
          targetDataRoomId: targetDataroomId,
          documentIds: documentsList.map((d) => d.id),
          targetFolderId: ctl.destination.selectedFolderId,
          mode,
          organizationId,
        });
        if (!docResult.success) {
          errors.push(docResult.error || t`Document transfer failed`);
        } else {
          anySucceeded = true;
          documentTransfer = docResult.data;
        }
      }

      if (totalFolders > 0) {
        const folderResult = await transferRoomFolders({
          sourceDataRoomId,
          targetDataRoomId: targetDataroomId,
          roomFolderIds: foldersList.map((f) => f.id),
          targetFolderId: ctl.destination.selectedFolderId,
          mode,
          organizationId,
        });
        if (!folderResult.success) {
          errors.push(folderResult.error || t`Folder transfer failed`);
        } else {
          anySucceeded = true;
          folderTransfer = folderResult.data;
        }
      }

      await ctl.finishTransfer({
        targetDataroomId,
        result: {
          errors,
          anySucceeded,
          promptDocumentIds: documentTransfer?.promptDocumentIds,
          promptDocuments: folderTransfer?.promptDocuments,
        },
        documentsList,
        partialDescription: t`Some items were transferred. Review the destination dataroom.`,
        failureDescription: t`Files were transferred; you can set link file permissions later.`,
        logLabel: "listApproveLinks failed after transfer:",
        sourceRoomId: sourceDataRoomId,
        successToast: () => {
          const nothingAdded =
            mode === "copy" &&
            documentTransfer !== undefined &&
            (documentTransfer.addedCount ?? 1) === 0 &&
            !folderTransfer;
          const message = nothingAdded
            ? t`Items were already in the other dataroom`
            : mode === "move"
              ? t`Items moved to the other dataroom`
              : t`Items copied to the other dataroom`;
          const targetDataroomName = ctl.isCreatingNew
            ? ctl.newDataroomName.trim()
            : (otherDatarooms.find(
                (otherDataroom) => otherDataroom.id === targetDataroomId,
              )?.name ?? "");
          const navigatePath = roomUrlBySlug(
            organizationSlug,
            targetDataroomId,
          );
          toast.success(message, {
            description: targetDataroomName
              ? t`Click on the button to open "${targetDataroomName}"`
              : undefined,
            action: {
              label: t`Open`,
              onClick: () => router.push(navigatePath),
            },
          });
        },
      });
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : t`Transfer failed`;
      ctl.setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      ctl.setIsSubmitting(false);
    }
  };

  const title =
    mode === "move" ? t`Move to another dataroom` : t`Add to another dataroom`;

  return {
    selectedDataroomId: ctl.selectedDataroomId,
    setSelectedDataroomId: ctl.setSelectedDataroomId,
    isCreatingNew: ctl.isCreatingNew,
    setIsCreatingNew: ctl.setIsCreatingNew,
    newDataroomName: ctl.newDataroomName,
    setNewDataroomName: ctl.setNewDataroomName,
    isSubmitting: ctl.isSubmitting,
    error: ctl.error,
    setError: ctl.setError,
    newFilePermsOpen: ctl.newFilePermsOpen,
    pendingPermDocs: ctl.pendingPermDocs,
    newFilePermissionsLinks: ctl.newFilePermissionsLinks,
    promptRoomId: ctl.promptRoomId,
    destination: ctl.destination,
    otherDatarooms,
    isDataroomsPending: ctl.isDataroomsPending,
    roomCap: ctl.roomCap,
    resetFormState: ctl.resetFormState,
    handleDialogOpenChange: ctl.handleDialogOpenChange,
    handleSubmit,
    title,
    totalFolders,
    totalDocuments,
  };
}
