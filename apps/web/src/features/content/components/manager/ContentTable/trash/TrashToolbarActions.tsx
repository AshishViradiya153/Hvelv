"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { SendToBack, Trash2 } from "@hvelv/ui/components/icons";

import { lockIcon, upgradePlanMsg } from "@/features/billing";

type Props = {
  visible: boolean;
  hasTrashRecovery: boolean;
  canPermanentDeleteInTrash: boolean;
  isTrashLoading: "restore-all" | "empty" | null;
  onRestoreAll: () => void;
  onEmptyTrash: () => void;
};

/** Restore-all / empty-trash toolbar pair for the trash view. */
export function TrashToolbarActions({
  visible,
  hasTrashRecovery,
  canPermanentDeleteInTrash,
  isTrashLoading,
  onRestoreAll,
  onEmptyTrash,
}: Props) {
  const { t } = useLingui();
  if (!visible) return null;
  const trashPlan = t(upgradePlanMsg("trashRecovery"));
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        icon={lockIcon(!hasTrashRecovery, <SendToBack className="h-4 w-4" />)}
        text={t`Restore all`}
        tooltip={
          hasTrashRecovery
            ? t`Restore all items in this folder's trash`
            : t`Upgrade to ${trashPlan} to restore items from trash`
        }
        loading={isTrashLoading === "restore-all"}
        disabled={isTrashLoading !== null}
        onClick={onRestoreAll}
      />
      <Button
        variant="outline"
        size="sm"
        icon={<Trash2 className="h-4 w-4" />}
        text={t`Empty trash`}
        tooltip={
          canPermanentDeleteInTrash
            ? t`Permanently delete all items in this folder's trash`
            : t`Only admins and owners can permanently delete.`
        }
        loading={isTrashLoading === "empty"}
        disabled={isTrashLoading !== null || !canPermanentDeleteInTrash}
        onClick={onEmptyTrash}
      />
    </>
  );
}
