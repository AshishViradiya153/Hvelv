"use client";

import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { SendToBack, Trash2 } from "@hvelv/ui/components/icons";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { lockIcon, upgradePlanMsg } from "@/features/billing";

export const trashActionMessages = {
  restore: msg`Restore`,
  deletePermanently: msg`Delete permanently`,
  permanentDeleteAdminOnly: msg`Only admins and owners can permanently delete.`,
  trashRecoveryUpgrade: (plan: string) =>
    msg`Upgrade to ${plan} to restore items from trash.`,
  moveToTrash: msg`Move to trash`,
} as const;

const DESTRUCTIVE_HOVER =
  "w-full hover:bg-destructive/10 dark:hover:bg-destructive/20 hover:text-destructive";

type TrashOptions = {
  canPermanentDeleteInTrash: boolean;
  hasTrashRecovery: boolean;
  translate: TrMsg;
};

export function appendActiveTrashOptions(
  opts: DropdownOption[],
  input: TrashOptions,
) {
  const { canPermanentDeleteInTrash, hasTrashRecovery, translate } = input;

  if (hasTrashRecovery) {
    opts.push({
      value: "trash",
      label: translate(trashActionMessages.moveToTrash),
      icon: <Trash2 className="h-4 w-4" />,
      itemVariant: "destructive",
      className: DESTRUCTIVE_HOVER,
    });
    return;
  }

  opts.push({
    value: "trash",
    label: translate(trashActionMessages.moveToTrash),
    icon: lockIcon(true, <Trash2 className="h-4 w-4" />),
    tooltip: translate(
      trashActionMessages.trashRecoveryUpgrade(
        translate(upgradePlanMsg("trashRecovery")),
      ),
    ),
  });

  if (canPermanentDeleteInTrash) {
    opts.push({
      value: "delete-permanent",
      label: translate(trashActionMessages.deletePermanently),
      icon: <Trash2 className="h-4 w-4" />,
      itemVariant: "destructive",
      className: DESTRUCTIVE_HOVER,
    });
  } else {
    opts.push({
      value: "delete-permanent-disabled",
      label: translate(trashActionMessages.deletePermanently),
      icon: <Trash2 className="h-4 w-4" />,
      disabled: true,
      tooltip: translate(trashActionMessages.permanentDeleteAdminOnly),
      className: "cursor-not-allowed opacity-50",
    });
  }
}

export function buildDeletedRowOptions(
  input: TrashOptions & {
    separatorId: string;
    permanentDelete?: DropdownOption | undefined;
  },
): DropdownOption[] {
  const {
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    translate,
    separatorId,
    permanentDelete,
  } = input;

  const opts: DropdownOption[] = [
    {
      value: "restore",
      label: translate(trashActionMessages.restore),
      icon: lockIcon(!hasTrashRecovery, <SendToBack className="h-4 w-4" />),
      tooltip: hasTrashRecovery
        ? undefined
        : translate(
            trashActionMessages.trashRecoveryUpgrade(
              translate(upgradePlanMsg("trashRecovery")),
            ),
          ),
    },
    { type: "separator", id: separatorId },
  ];

  if (permanentDelete) {
    opts.push(permanentDelete);
    return opts;
  }

  if (!canPermanentDeleteInTrash) {
    opts.push({
      value: "delete-permanent-disabled",
      label: translate(trashActionMessages.deletePermanently),
      icon: <Trash2 className="h-4 w-4" />,
      disabled: true,
      tooltip: translate(trashActionMessages.permanentDeleteAdminOnly),
      className: "cursor-not-allowed opacity-50",
    });
    return opts;
  }

  opts.push({
    value: "delete-permanent",
    label: translate(trashActionMessages.deletePermanently),
    icon: <Trash2 className="h-4 w-4" />,
    itemVariant: "destructive",
    className: DESTRUCTIVE_HOVER,
  });
  return opts;
}
