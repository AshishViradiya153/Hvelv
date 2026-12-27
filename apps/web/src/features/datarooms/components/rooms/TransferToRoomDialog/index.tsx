"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { ArrowRightLeft, Copy, Folder } from "@hvelv/ui/components/icons";

import { NewFileLinkPermsSheet } from "@/features/content";
import {
  approveSheetKey,
  toastApproveSkipped,
} from "@/features/datarooms/shared/approveEachPrompt.ts";

import { Description } from "./Description";
import { TransferToRoomForm } from "./TransferToRoomForm";
import { useSubmit, type TransferRoomMode } from "./useSubmit";

interface TransferToRoomDialogProps {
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

export function TransferToRoomDialog({
  onClose,
  organizationId,
  organizationSlug,
  sourceDataRoomId,
  mode,
  items,
  onSuccess,
}: TransferToRoomDialogProps) {
  const { t, i18n } = useLingui();
  const {
    selectedDataroomId,
    setSelectedDataroomId,
    isCreatingNew,
    setIsCreatingNew,
    newDataroomName,
    setNewDataroomName,
    isSubmitting,
    error,
    setError,
    newFilePermsOpen,
    pendingPermDocs,
    newFilePermissionsLinks,
    promptRoomId,
    destination,
    otherDatarooms,
    isDataroomsPending,
    roomCap,
    resetFormState,
    handleDialogOpenChange,
    handleSubmit,
    title,
    totalFolders,
    totalDocuments,
  } = useSubmit({
    onClose,
    organizationId,
    organizationSlug,
    sourceDataRoomId,
    mode,
    items,
    onSuccess,
  });

  return (
    <>
      <Dialog open onOpenChange={handleDialogOpenChange}>
        <DialogContent
          className="sm:max-w-md"
          onPointerDownOutside={(e) => {
            if (newFilePermsOpen) {
              e.preventDefault();
            }
          }}
          onEscapeKeyDown={(e) => {
            if (newFilePermsOpen) {
              e.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {mode === "move" ? (
                <ArrowRightLeft className="h-5 w-5" />
              ) : (
                <Copy className="h-5 w-5" />
              )}
              {title}
            </DialogTitle>
            <DialogDescription>
              <Description
                mode={mode}
                totalFolders={totalFolders}
                totalDocuments={totalDocuments}
              />
            </DialogDescription>
          </DialogHeader>
          <TransferToRoomForm
            isCreatingNew={isCreatingNew}
            setIsCreatingNew={setIsCreatingNew}
            newDataroomName={newDataroomName}
            setNewDataroomName={setNewDataroomName}
            selectedDataroomId={selectedDataroomId}
            setSelectedDataroomId={setSelectedDataroomId}
            destination={destination}
            roomCap={roomCap}
            isSubmitting={isSubmitting}
            isDataroomsPending={isDataroomsPending}
            otherDatarooms={otherDatarooms}
            error={error}
            setError={setError}
            organizationId={organizationId}
            organizationSlug={organizationSlug}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDialogOpenChange(false)}
              disabled={isSubmitting || newFilePermsOpen}
              text={t`Cancel`}
            />
            <Button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={
                isSubmitting ||
                newFilePermsOpen ||
                (isCreatingNew
                  ? !newDataroomName.trim()
                  : !selectedDataroomId) ||
                isDataroomsPending ||
                (totalDocuments === 0 && totalFolders === 0)
              }
              loading={isSubmitting}
              icon={
                mode === "move" ? (
                  <ArrowRightLeft className="h-4 w-4" />
                ) : (
                  <Folder className="h-4 w-4" />
                )
              }
              text={
                isSubmitting
                  ? mode === "move"
                    ? t`Moving…`
                    : t`Copying…`
                  : mode === "move"
                    ? t`Move`
                    : t`Copy`
              }
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NewFileLinkPermsSheet
        key={approveSheetKey(pendingPermDocs, newFilePermissionsLinks)}
        open={newFilePermsOpen}
        documents={pendingPermDocs}
        links={newFilePermissionsLinks}
        dataRoomId={promptRoomId}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        onClose={(reason) => {
          if (reason === "dismissed") {
            toastApproveSkipped((message) => i18n._(message));
          }
          resetFormState();
          onClose();
        }}
      />
      {roomCap.LimitDialog}
    </>
  );
}
