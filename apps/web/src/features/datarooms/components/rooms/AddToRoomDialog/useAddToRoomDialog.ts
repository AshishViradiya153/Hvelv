"use client";

import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { addDocs, addFolders } from "@/lib/actions/addToRoom";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";

import { useRoomItemsDialog } from "../useRoomItemsDialog";

export type AddToRoomMode = "add" | "move";

export type AddToRoomDialogItems = {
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

export type AddToRoomDialogController = ReturnType<typeof useAddToRoomDialog>;

export function useAddToRoomDialog({
  organizationId,
  organizationSlug,
  items,
  mode = "add",
  onClose,
  onSuccess,
}: {
  organizationId: string;
  organizationSlug: string;
  items: AddToRoomDialogItems;
  mode?: AddToRoomMode | undefined;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
}) {
  const { t } = useLingui();
  const router = useRouter();
  const ctl = useRoomItemsDialog({
    organizationId,
    organizationSlug,
    roomsQuery: { organizationSlug },
    onClose,
    onSuccess,
  });

  const foldersList = items.folders || [];
  const documentsList = items.documents || [];
  const totalFolders = foldersList.length;
  const totalDocuments = documentsList.length;

  const isMove = mode === "move";

  const handleSubmit = async () => {
    ctl.setError(null);
    ctl.setIsSubmitting(true);

    try {
      if (totalDocuments === 0 && totalFolders === 0) {
        ctl.setError(isMove ? t`No items to move` : t`No items to add`);
        return;
      }

      const targetDataroomId = await ctl.resolveTargetRoomId();
      if (!targetDataroomId) return;

      const errors: string[] = [];
      let anySucceeded = false;
      let promptDocumentIds: string[] | undefined;
      let promptDocuments:
        | Array<{ id: string; name: string; contentType: string | null }>
        | undefined;
      let folderMovedDocumentIds = new Set<string>();

      // Folders first: folder adds move their documents along, and the
      // direct-add list below dedupes against them.
      if (totalFolders > 0) {
        const folderResult = await addFolders({
          folderIds: foldersList.map((f) => f.id),
          dataRoomId: targetDataroomId,
          targetFolderId: ctl.destination.selectedFolderId,
          organizationId,
          hideFromLibrary: isMove,
        });
        if (!folderResult.success) {
          errors.push(folderResult.error || t`Failed to add folders`);
        } else {
          anySucceeded = true;
          promptDocuments = folderResult.data.promptDocuments;
          if (folderResult.data.sourceDocumentIds?.length) {
            folderMovedDocumentIds = new Set(
              folderResult.data.sourceDocumentIds,
            );
          }
        }
      }

      const documentsForDirectAdd =
        isMove && folderMovedDocumentIds.size > 0
          ? documentsList.filter((doc) => !folderMovedDocumentIds.has(doc.id))
          : documentsList;

      if (documentsForDirectAdd.length > 0) {
        const docResult = await addDocs({
          documentIds: documentsForDirectAdd.map((d) => d.id),
          dataRoomId: targetDataroomId,
          folderId: ctl.destination.selectedFolderId,
          organizationId,
          hideFromLibrary: isMove,
        });
        if (!docResult.success) {
          errors.push(docResult.error || t`Failed to add documents`);
        } else {
          anySucceeded = true;
          promptDocumentIds = docResult.data.promptDocumentIds;
        }
      }

      await ctl.finishTransfer({
        targetDataroomId,
        result: {
          errors,
          anySucceeded,
          promptDocumentIds,
          promptDocuments,
        },
        documentsList,
        partialDescription: t`Some items were added. Review the destination dataroom.`,
        failureDescription: isMove
          ? t`Items were moved; you can set link file permissions later.`
          : t`Items were added; you can set link file permissions later.`,
        logLabel: isMove
          ? "listApproveLinks failed after move to dataroom:"
          : "listApproveLinks failed after add to dataroom:",
        successToast: () => {
          const message = isMove
            ? ctl.isCreatingNew
              ? t`Dataroom created and items moved successfully`
              : t`Items moved to dataroom successfully`
            : ctl.isCreatingNew
              ? t`Dataroom created and items added successfully`
              : t`Items added to dataroom successfully`;

          const navigatePath = roomUrlBySlug(
            organizationSlug,
            targetDataroomId,
          );
          const targetName = ctl.isCreatingNew
            ? ctl.newDataroomName.trim()
            : (ctl.datarooms.find((d) => d.id === targetDataroomId)?.name ??
              "");
          toast.success(message, {
            description: targetName
              ? t`Click on the button to open "${targetName}"`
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
        err instanceof Error
          ? err.message
          : isMove
            ? t`Failed to move items to dataroom`
            : t`Failed to add items to dataroom`;
      ctl.setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      ctl.setIsSubmitting(false);
    }
  };

  return {
    mode,
    selectedDataroomId: ctl.selectedDataroomId,
    setSelectedDataroomId: ctl.setSelectedDataroomId,
    isCreatingNew: ctl.isCreatingNew,
    setIsCreatingNew: ctl.setIsCreatingNew,
    newDataroomName: ctl.newDataroomName,
    setNewDataroomName: ctl.setNewDataroomName,
    isSubmitting: ctl.isSubmitting,
    error: ctl.error,
    setError: ctl.setError,
    destination: ctl.destination,
    newFilePermsOpen: ctl.newFilePermsOpen,
    pendingPermDocs: ctl.pendingPermDocs,
    newFilePermissionsLinks: ctl.newFilePermissionsLinks,
    promptRoomId: ctl.promptRoomId,
    datarooms: ctl.datarooms,
    isDataroomsPending: ctl.isDataroomsPending,
    roomCap: ctl.roomCap,
    totalFolders,
    totalDocuments,
    resetFormState: ctl.resetFormState,
    handleDialogOpenChange: ctl.handleDialogOpenChange,
    handleSubmit,
  };
}
