"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";

import { PowerIcon } from "@/features/billing";

import type { AddToRoomDialogController } from "./useAddToRoomDialog";

export function DataroomModeToggle({
  dialog,
}: {
  dialog: AddToRoomDialogController;
}) {
  const { t } = useLingui();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant={!dialog.isCreatingNew ? "default" : "outline"}
          onClick={() => {
            dialog.setIsCreatingNew(false);
            dialog.setNewDataroomName("");
            dialog.destination.resetDestination();
            dialog.setError(null);
          }}
          text={t`Select Existing`}
        />
        <Button
          type="button"
          variant={dialog.isCreatingNew ? "default" : "outline"}
          onClick={() => {
            dialog.roomCap.guard(() => {
              dialog.setIsCreatingNew(true);
              dialog.setSelectedDataroomId("");
              dialog.destination.resetDestination();
              dialog.setError(null);
            });
          }}
          disabled={!dialog.roomCap.dataReady}
          icon={
            dialog.roomCap.atCapacity ? (
              <PowerIcon className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )
          }
          text={t`Create New`}
        />
      </div>
    </div>
  );
}
