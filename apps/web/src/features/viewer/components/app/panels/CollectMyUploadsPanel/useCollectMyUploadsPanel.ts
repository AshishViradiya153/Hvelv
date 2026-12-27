"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  clampName,
  deleteMyUpload,
  deleteViewerFolder,
  fileBase,
  FOLDER_NAME_MAX,
  moveMyUpload,
  renameMyUpload,
  renameViewerFolder,
  resolveName,
  type MyUploadRow,
  type ViewerFolderRow,
} from "@/features/sharing";

interface MyUploadsOptions {
  linkId: string;
  onDeleted?: ((documentId: string) => void) | undefined;
  onRefresh: () => void;
}

export function useCollectMyUploadsPanel({
  linkId,
  onDeleted,
  onRefresh,
}: MyUploadsOptions) {
  const { t, i18n } = useLingui();
  const tr = React.useMemo(() => msgTr(i18n), [i18n]);
  const [deleteTarget, setDeleteTarget] = React.useState<MyUploadRow | null>(
    null,
  );
  const [renameTarget, setRenameTarget] = React.useState<MyUploadRow | null>(
    null,
  );
  const [renameDraft, setRenameDraft] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);

  const [moveTarget, setMoveTarget] = React.useState<MyUploadRow | null>(null);

  const [folderRenameTarget, setFolderRenameTarget] =
    React.useState<ViewerFolderRow | null>(null);
  const [folderRenameDraft, setFolderRenameDraft] = React.useState("");
  const [folderRenaming, setFolderRenaming] = React.useState(false);

  const [folderDeleteTarget, setFolderDeleteTarget] =
    React.useState<ViewerFolderRow | null>(null);
  const [folderDeleting, setFolderDeleting] = React.useState(false);

  const openRename = React.useCallback((row: MyUploadRow) => {
    setRenameTarget(row);
    // Extension is locked in the UI; server also re-applies keepExt.
    setRenameDraft(fileBase(row.name));
  }, []);

  const openMove = React.useCallback((row: MyUploadRow) => {
    setMoveTarget(row);
  }, []);

  const openFolderRename = React.useCallback((folder: ViewerFolderRow) => {
    setFolderRenameTarget(folder);
    setFolderRenameDraft(folder.name);
  }, []);

  const confirmDelete = async (): Promise<boolean> => {
    if (!deleteTarget || deleting) return false;
    setDeleting(true);
    try {
      const result = await deleteMyUpload(linkId, deleteTarget.documentId, tr);
      if (!result.ok) {
        toast.error(result.error || t`Failed to delete file`);
        return false;
      }
      toast.success(t`File removed`);
      setDeleteTarget(null);
      onDeleted?.(deleteTarget.documentId);
      onRefresh();
      return true;
    } finally {
      setDeleting(false);
    }
  };

  const confirmRename = async () => {
    if (!renameTarget || renaming) return;
    const base = renameDraft.trim();
    if (!base) {
      toast.error(t`Name is required`);
      return;
    }
    const nextName = clampName(resolveName(renameTarget.name, base, true));

    setRenaming(true);
    try {
      const result = await renameMyUpload(
        linkId,
        renameTarget.documentId,
        nextName,
        tr,
      );
      if (!result.ok) {
        toast.error(result.error || t`Failed to update name`);
        return;
      }
      if (result.renamed === false) {
        setRenameTarget(null);
        return;
      }
      toast.success(t`Name updated`);
      setRenameTarget(null);
      onRefresh();
    } finally {
      setRenaming(false);
    }
  };

  const confirmMove = async (
    targetParentId: string | null,
  ): Promise<{ success: boolean; error?: string | undefined }> => {
    if (!moveTarget) {
      return { success: false, error: t`Failed to move file` };
    }
    const result = await moveMyUpload(
      linkId,
      moveTarget.documentId,
      targetParentId,
      tr,
    );
    if (!result.ok) {
      return { success: false, error: result.error || t`Failed to move file` };
    }
    onRefresh();
    return { success: true };
  };

  const confirmFolderRename = async () => {
    if (!folderRenameTarget || folderRenaming) return;
    const nextName = folderRenameDraft.trim().slice(0, FOLDER_NAME_MAX);
    if (!nextName) {
      toast.error(t`Folder name is required`);
      return;
    }
    if (nextName === folderRenameTarget.name) {
      setFolderRenameTarget(null);
      return;
    }
    setFolderRenaming(true);
    try {
      const result = await renameViewerFolder(
        linkId,
        folderRenameTarget.id,
        nextName,
        tr,
      );
      if (!result.ok) {
        toast.error(result.error || t`Failed to rename folder`);
        return;
      }
      toast.success(t`Folder renamed`);
      setFolderRenameTarget(null);
      onRefresh();
    } finally {
      setFolderRenaming(false);
    }
  };

  const confirmFolderDelete = async (): Promise<boolean> => {
    if (!folderDeleteTarget || folderDeleting) return false;
    setFolderDeleting(true);
    try {
      const result = await deleteViewerFolder(
        linkId,
        folderDeleteTarget.id,
        tr,
      );
      if (!result.ok) {
        toast.error(result.error || t`Failed to delete folder`);
        return false;
      }
      toast.success(t`Folder removed`);
      setFolderDeleteTarget(null);
      onRefresh();
      return true;
    } finally {
      setFolderDeleting(false);
    }
  };

  return {
    deleteTarget,
    renameTarget,
    renameDraft,
    deleting,
    renaming,
    openRename,
    setDeleteTarget,
    setRenameTarget,
    setRenameDraft,
    confirmDelete,
    confirmRename,
    moveTarget,
    openMove,
    setMoveTarget,
    confirmMove,
    folderRenameTarget,
    folderRenameDraft,
    folderRenaming,
    openFolderRename,
    setFolderRenameTarget,
    setFolderRenameDraft,
    confirmFolderRename,
    folderDeleteTarget,
    folderDeleting,
    setFolderDeleteTarget,
    confirmFolderDelete,
  };
}
