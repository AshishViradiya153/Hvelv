"use client";

import { useLingui } from "@lingui/react/macro";

import { DeleteDialog } from "@/components/common/DeleteDialog";
import { RenameItemDialog } from "@/components/common/RenameItemDialog";
import { AssignTagsDialogHost, useAssignTagsFlow } from "@/features/tags";

import { ArchiveGroupDialog } from "./ArchiveGroupDialog";
import type { GroupRow } from "./useGroupsList";

interface GroupsListDialogsProps {
  assignTagsFlow: ReturnType<typeof useAssignTagsFlow>;
  refresh: () => void;
  isRenameOpen: boolean;
  groupToRename: GroupRow | null;
  onRenameClose: () => void;
  onRenameSubmit: (
    name: string,
  ) => Promise<{ success: boolean; error?: string | undefined }>;
  onRenameSuccess: (data?: { id: string; name: string }) => void;
  isDeleteOpen: boolean;
  groupToDelete: GroupRow | null;
  onDeleteClose: () => void;
  deleteDescription: string;
  onDeleteConfirm: () => Promise<{
    success: boolean;
    error?: string | undefined;
  }>;
  isArchiveOpen: boolean;
  isArchived: boolean;
  archiveDescription: string;
  onArchiveClose: () => void;
  onArchiveConfirm: () => Promise<{
    success: boolean;
    error?: string | undefined;
  }>;
}

export function Dialogs({
  assignTagsFlow,
  refresh,
  isRenameOpen,
  groupToRename,
  onRenameClose,
  onRenameSubmit,
  onRenameSuccess,
  isDeleteOpen,
  groupToDelete,
  onDeleteClose,
  deleteDescription,
  onDeleteConfirm,
  isArchiveOpen,
  isArchived,
  archiveDescription,
  onArchiveClose,
  onArchiveConfirm,
}: GroupsListDialogsProps) {
  const { t } = useLingui();

  return (
    <>
      <AssignTagsDialogHost
        session={assignTagsFlow.session}
        tagOptions={assignTagsFlow.tagOptions}
        handleCreateTag={assignTagsFlow.handleCreateTag}
        isAssignTagsPending={assignTagsFlow.isAssignTagsPending}
        onClose={assignTagsFlow.close}
        saveTagIdsMany={assignTagsFlow.saveTagIdsMany}
        onAfterSave={refresh}
        LimitDialog={assignTagsFlow.LimitDialog}
      />

      <RenameItemDialog
        isOpen={isRenameOpen}
        onClose={onRenameClose}
        defaultName={groupToRename?.name ?? ""}
        title={t`Edit group name`}
        label={t`Group name`}
        placeholder={t`Enter group name`}
        submitButtonText={t`Save`}
        itemType="group"
        itemLabel={t`group`}
        onSubmit={async ({ name }) => {
          if (!groupToRename) {
            return { success: false, error: t`No group selected` };
          }
          return onRenameSubmit(name);
        }}
        onSuccess={onRenameSuccess}
      />

      <ArchiveGroupDialog
        isOpen={isArchiveOpen}
        onClose={onArchiveClose}
        isArchived={isArchived}
        description={archiveDescription}
        onConfirm={onArchiveConfirm}
      />

      <DeleteDialog
        isOpen={isDeleteOpen}
        onClose={onDeleteClose}
        onConfirm={onDeleteConfirm}
        title={t`Delete group permanently`}
        description={deleteDescription}
        confirmText={t`This cannot be undone.`}
        confirmWord={groupToDelete?.name ?? ""}
        confirmLabel={t`Delete permanently`}
        deletingLabel={t`Deleting`}
      />
    </>
  );
}
