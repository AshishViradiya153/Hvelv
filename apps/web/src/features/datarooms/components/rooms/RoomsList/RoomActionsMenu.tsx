"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  Archive,
  ArchiveRestore,
  Pin,
  PinOff,
  Tags,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import { type DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import { useOrgIdentity } from "@/features/organization";

export interface RoomActionsMenuProps {
  pinned: boolean;
  isArchivedTab: boolean;
  canManage: boolean;
  onRename: () => void;
  onAssignTags: () => void;
  onTogglePin: () => void;
  onArchive: () => void;
}

export function RoomActionsMenu({
  pinned,
  isArchivedTab,
  canManage,
  onRename,
  onAssignTags,
  onTogglePin,
  onArchive,
}: RoomActionsMenuProps) {
  const { t } = useLingui();
  const { can } = useOrgIdentity();
  const canArchive = can("admin");

  const actionOptions = useMemo((): DropdownOption[] => {
    const actions: DropdownOption[] = [];

    if (!isArchivedTab) {
      actions.push({
        value: "rename",
        label: t`Edit name`,
        icon: <EditIcon className="h-4 w-4" />,
      });
      actions.push({
        value: "assign-tags",
        label: t`Assign tags`,
        icon: <Tags className="h-4 w-4" />,
      });
    }

    actions.push({
      value: pinned ? "unpin" : "pin",
      label: pinned ? t`Unpin from sidebar` : t`Pin to sidebar`,
      icon: pinned ? (
        <PinOff className="h-4 w-4" />
      ) : (
        <Pin className="h-4 w-4" />
      ),
    });

    if (canManage && canArchive) {
      actions.push({
        value: isArchivedTab ? "unarchive" : "archive",
        label: isArchivedTab ? t`Unarchive` : t`Archive`,
        icon: isArchivedTab ? (
          <ArchiveRestore className="h-4 w-4" />
        ) : (
          <Archive className="h-4 w-4" />
        ),
      });
    }

    return actions;
  }, [canArchive, canManage, isArchivedTab, pinned, t]);

  return (
    <RowActionsMenu
      stopPropagation={false}
      options={actionOptions}
      onAction={(action) => {
        if (!action) return;
        if (action === "rename") {
          onRename();
          return;
        }
        if (action === "assign-tags") {
          onAssignTags();
          return;
        }
        if (action === "pin" || action === "unpin") {
          onTogglePin();
          return;
        }
        if (action === "archive" || action === "unarchive") {
          onArchive();
        }
      }}
    />
  );
}
