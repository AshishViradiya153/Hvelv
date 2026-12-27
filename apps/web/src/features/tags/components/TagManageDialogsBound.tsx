"use client";

import type { TagManageActions } from "../hooks/useTagManageActions";
import { TagManageDialogs } from "./TagManageDialogs";

export function TagManageDialogsBound({
  actions,
}: {
  actions: TagManageActions;
}) {
  return (
    <TagManageDialogs
      selectedTag={actions.selectedTag}
      isDeleteOpen={actions.isDeleteOpen}
      isEditOpen={actions.isEditOpen}
      isPending={actions.isPending}
      editName={actions.editName}
      editColor={actions.editColor}
      onDeleteDialogOpenChange={actions.onDeleteDialogChange}
      onEditDialogOpenChange={actions.handleEditDialogOpenChange}
      onEditNameChange={actions.setEditName}
      onEditColorChange={actions.setEditColor}
      onConfirmDelete={actions.confirmDelete}
      onConfirmEdit={actions.confirmEdit}
      onCancelDelete={actions.cancelDelete}
      onCancelEdit={actions.cancelEdit}
    />
  );
}
