"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

import type { AddToRoomDialogController } from "./useAddToRoomDialog";

export function SelectDataroomSection({
  dialog,
}: {
  dialog: AddToRoomDialogController;
}) {
  const { t } = useLingui();
  return (
    <div className="space-y-2">
      <label htmlFor="dataroom-select" className="text-sm font-medium">
        <Trans>Select Dataroom</Trans>
      </label>
      <DropdownSelect
        value={dialog.selectedDataroomId}
        placeholder={t`Choose a dataroom`}
        disabled={dialog.isSubmitting || dialog.isDataroomsPending}
        options={
          dialog.isDataroomsPending
            ? [
                {
                  value: "__loading__",
                  label: t`Loading datarooms...`,
                  disabled: true,
                },
              ]
            : dialog.datarooms.length > 0
              ? dialog.datarooms.map((dataroom) => ({
                  value: dataroom.id,
                  label: dataroom.name,
                  keywords: [dataroom.name, dataroom.id].filter(Boolean),
                }))
              : [
                  {
                    value: "__none__",
                    label: t`No datarooms available`,
                    disabled: true,
                  },
                ]
        }
        onValueChange={(value) => {
          dialog.setSelectedDataroomId(
            dialog.destination.selectDataroom(value),
          );
          dialog.setError(null);
        }}
      />
    </div>
  );
}
