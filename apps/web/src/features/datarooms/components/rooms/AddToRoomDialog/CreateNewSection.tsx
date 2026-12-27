"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Input } from "@hvelv/ui/components/input";

import type { AddToRoomDialogController } from "./useAddToRoomDialog";

export function CreateNewSection({
  dialog,
}: {
  dialog: AddToRoomDialogController;
}) {
  const { t } = useLingui();
  return (
    <div className="space-y-2">
      <label htmlFor="dataroom-name" className="text-sm font-medium">
        <Trans>Dataroom Name</Trans>
      </label>
      <Input
        id="dataroom-name"
        placeholder={t`Enter dataroom name`}
        value={dialog.newDataroomName}
        onChange={(e) => {
          dialog.setNewDataroomName(e.target.value);
          dialog.setError(null);
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !dialog.isSubmitting &&
            dialog.newDataroomName.trim()
          ) {
            e.preventDefault();
            void dialog.handleSubmit();
          }
        }}
        disabled={dialog.isSubmitting}
        autoFocus
      />
    </div>
  );
}
