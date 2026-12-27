"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Folder } from "@hvelv/ui/components/icons";

import { NewFileLinkPermsSheet } from "@/features/content";
import {
  approveSheetKey,
  toastApproveSkipped,
} from "@/features/datarooms/shared/approveEachPrompt.ts";
import { RoomFolderPicker } from "@/features/folders";

import { AddToRoomDescription } from "./AddToRoomDescription";
import { AddToRoomFooter } from "./AddToRoomFooter";
import { CreateNewSection } from "./CreateNewSection";
import { DataroomModeToggle } from "./DataroomModeToggle";
import { SelectDataroomSection } from "./SelectDataroomSection";
import {
  useAddToRoomDialog,
  type AddToRoomDialogItems,
  type AddToRoomMode,
} from "./useAddToRoomDialog";

interface AddToRoomDialogProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  organizationSlug: string;
  items: AddToRoomDialogItems;
  mode?: AddToRoomMode | undefined;
  onSuccess?: (() => void) | undefined;
}

export function AddToRoomDialog({
  isOpen,
  onClose,
  organizationId,
  organizationSlug,
  items,
  mode = "add",
  onSuccess,
}: AddToRoomDialogProps) {
  const { t } = useLingui();
  const dialog = useAddToRoomDialog({
    organizationId,
    organizationSlug,
    items,
    mode,
    onClose,
    onSuccess,
  });

  return (
    <>
      <Dialog open={isOpen} onOpenChange={dialog.handleDialogOpenChange}>
        <DialogContent
          className="sm:max-w-md"
          onPointerDownOutside={(e) => {
            if (dialog.newFilePermsOpen) {
              e.preventDefault();
            }
          }}
          onEscapeKeyDown={(e) => {
            if (dialog.newFilePermsOpen) {
              e.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Folder className="h-5 w-5" />
              {mode === "move" ? (
                <Trans>Move to Dataroom</Trans>
              ) : (
                <Trans>Add to Dataroom</Trans>
              )}
            </DialogTitle>
            <DialogDescription>
              <AddToRoomDescription
                mode={mode}
                totalFolders={dialog.totalFolders}
                totalDocuments={dialog.totalDocuments}
              />
            </DialogDescription>
          </DialogHeader>
          <DialogSection className="space-y-4">
            <DataroomModeToggle dialog={dialog} />

            {dialog.isCreatingNew ? (
              <CreateNewSection dialog={dialog} />
            ) : (
              <SelectDataroomSection dialog={dialog} />
            )}

            {!dialog.isCreatingNew && dialog.selectedDataroomId ? (
              <RoomFolderPicker
                scope={{
                  kind: "dataroom",
                  organizationId,
                  organizationSlug,
                  dataroomId: dialog.selectedDataroomId,
                }}
                selectedFolderId={dialog.destination.selectedFolderId}
                onSelectFolder={dialog.destination.setSelectedFolderId}
              />
            ) : null}

            {dialog.error && (
              <p className="text-destructive text-sm">{dialog.error}</p>
            )}
          </DialogSection>
          <AddToRoomFooter dialog={dialog} />
        </DialogContent>
      </Dialog>

      <NewFileLinkPermsSheet
        key={approveSheetKey(
          dialog.pendingPermDocs,
          dialog.newFilePermissionsLinks,
        )}
        open={dialog.newFilePermsOpen}
        documents={dialog.pendingPermDocs}
        links={dialog.newFilePermissionsLinks}
        dataRoomId={dialog.promptRoomId}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        onClose={(reason) => {
          if (reason === "dismissed") {
            toastApproveSkipped(t);
          }
          dialog.resetFormState();
          onClose();
        }}
      />
      {dialog.roomCap.LimitDialog}
    </>
  );
}
