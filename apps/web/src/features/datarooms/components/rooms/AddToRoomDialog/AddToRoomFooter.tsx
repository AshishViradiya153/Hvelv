"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { DialogFooter } from "@hvelv/ui/components/dialog";
import { Folder } from "@hvelv/ui/components/icons";

import type { AddToRoomDialogController } from "./useAddToRoomDialog";

export function AddToRoomFooter({
  dialog,
}: {
  dialog: AddToRoomDialogController;
}) {
  const { t } = useLingui();
  return (
    <DialogFooter>
      <Button
        type="button"
        variant="outline"
        onClick={() => dialog.handleDialogOpenChange(false)}
        disabled={dialog.isSubmitting || dialog.newFilePermsOpen}
        text={t`Cancel`}
      />
      <Button
        type="button"
        onClick={() => void dialog.handleSubmit()}
        disabled={
          dialog.isSubmitting ||
          dialog.newFilePermsOpen ||
          (dialog.isCreatingNew
            ? !dialog.newDataroomName.trim()
            : !dialog.selectedDataroomId) ||
          dialog.isDataroomsPending ||
          (dialog.totalDocuments === 0 && dialog.totalFolders === 0)
        }
        loading={dialog.isSubmitting}
        icon={<Folder className="h-4 w-4" />}
        text={
          dialog.isSubmitting
            ? dialog.mode === "move"
              ? t`Moving`
              : t`Adding`
            : dialog.isCreatingNew
              ? dialog.mode === "move"
                ? t`Create & Move`
                : t`Create & Add`
              : dialog.mode === "move"
                ? t`Move to Dataroom`
                : t`Add to Dataroom`
        }
      />
    </DialogFooter>
  );
}
