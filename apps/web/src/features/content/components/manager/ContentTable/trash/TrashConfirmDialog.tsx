"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";

import type { TrashConfirmState } from "./useTrashConfirm";

type Props = {
  trashConfirm: TrashConfirmState | null;
  isTrashBusy: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export function TrashConfirmDialog({
  trashConfirm,
  isTrashBusy,
  onOpenChange,
  onConfirm,
}: Props) {
  const { t } = useLingui();
  if (!trashConfirm) return null;
  const trashItemCount = trashConfirm.rows.length;
  return (
    <ConfirmAlertDialog
      open
      onOpenChange={onOpenChange}
      title={
        trashConfirm.mode === "empty" ? (
          <Trans>Empty trash?</Trans>
        ) : (
          <Trans>Restore all items?</Trans>
        )
      }
      descriptionAsChild
      description={
        <div className="space-y-2">
          <p>
            {trashConfirm.mode === "empty" ? (
              <Trans>
                {trashItemCount} item(s) in this folder&apos;s trash will be
                permanently deleted. This cannot be undone.
              </Trans>
            ) : (
              <Trans>
                {trashItemCount} item(s) in this folder&apos;s trash will be
                restored to their previous places.
              </Trans>
            )}
          </p>
          {trashConfirm.error ? (
            <p className="text-destructive">{trashConfirm.error}</p>
          ) : null}
        </div>
      }
      confirmLabel={
        trashConfirm.mode === "empty" ? t`Empty trash` : t`Restore all`
      }
      destructive={trashConfirm.mode === "empty"}
      confirmLoading={isTrashBusy}
      onConfirm={onConfirm}
    />
  );
}
