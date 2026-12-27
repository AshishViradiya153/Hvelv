"use client";

import { useCallback, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { AdvancedGate } from "@/features/billing";
import {
  isOrgRestoreBlocked,
  restoreBlockedDescription,
  restoreBlockedTitle,
  type ContentDialogItems,
  type ContentScope,
  type useContentDialogs,
  type useContentMutations,
} from "@/features/content";
import type { useWorkbenchTabs } from "@/features/organization";
import type { ContentFilter } from "@/lib/constants";

import type { FolderTarget } from "./useFolderDialogs";

export type CompleteFolderMutation = (options?: {
  clearTableSelection?: boolean | undefined;
  includeDocuments?: boolean | undefined;
}) => Promise<void>;

interface UseFolderMutationDialogsOptions {
  activeFilter: ContentFilter;
  canPermanentDeleteInTrash: boolean;
  consumeMutationFolderIds: () => string[] | undefined;
  dialogs: ReturnType<typeof useContentDialogs>;
  hasTrashRecovery: boolean;
  isDataroom: boolean;
  mutations: ReturnType<typeof useContentMutations>;
  onClearSelection?: (() => void) | undefined;
  openFolderId: string | null;
  recordMoveTargetFolderId: (folderId: string | null) => void;
  rememberFolderParents: (folders: FolderTarget[]) => void;
  scope: ContentScope;
  toSelected: (folder: FolderTarget) => { id: string; name: string };
  trashGate: AdvancedGate;
  workbenchTabs: ReturnType<typeof useWorkbenchTabs>;
}

/** Trash/move/restore/delete dialogs and the row handlers that open them. */
export function useFolderMutationDialogs({
  activeFilter,
  canPermanentDeleteInTrash,
  consumeMutationFolderIds,
  dialogs,
  hasTrashRecovery,
  isDataroom,
  mutations,
  onClearSelection,
  openFolderId,
  recordMoveTargetFolderId,
  rememberFolderParents,
  scope,
  toSelected,
  trashGate,
  workbenchTabs,
}: UseFolderMutationDialogsOptions) {
  const { t, i18n } = useLingui();
  const {
    destroyItems,
    moveItems,
    permDeleteItems,
    refreshAfterMutation,
    restoreItems,
    trashItems,
  } = mutations;
  const lastTrashedFolderIdsRef = useRef<string[] | null>(null);
  /** Section destroy (skip trash dialog). */
  const sectionDestroyRef = useRef(false);

  const completeFolderMutation: CompleteFolderMutation = useCallback(
    async (options) => {
      await refreshAfterMutation({
        includeDocuments: options?.includeDocuments ?? false,
        folderIds: consumeMutationFolderIds(),
      });
      if (options?.clearTableSelection) {
        onClearSelection?.();
      }
    },
    [consumeMutationFolderIds, onClearSelection, refreshAfterMutation],
  );

  const finishFolderMutation = useCallback(async () => {
    await completeFolderMutation({
      clearTableSelection: true,
      includeDocuments: true,
    });
  }, [completeFolderMutation]);

  const confirmTrash = useCallback(
    async (items: ContentDialogItems) => {
      const folderIds = (items.folders ?? []).map((folder) => folder.id);
      const result = await trashItems({
        documentIds: [],
        folderIds,
        nodeIds: folderIds,
      });
      lastTrashedFolderIdsRef.current =
        result.success && result.folderIds ? result.folderIds : folderIds;
      return result;
    },
    [trashItems],
  );

  const confirmMove = useCallback(
    async (items: ContentDialogItems, targetFolderId: string | null = null) => {
      const folderIds = (items.folders ?? []).map((folder) => folder.id);
      recordMoveTargetFolderId(targetFolderId);
      return moveItems({
        documentIds: [],
        folderIds,
        nodeIds: folderIds,
        targetFolderId,
      });
    },
    [moveItems, recordMoveTargetFolderId],
  );

  const confirmRestore = useCallback(
    async (items: ContentDialogItems) => {
      const folderIds = (items.folders ?? []).map((folder) => folder.id);
      return restoreItems({
        documentIds: [],
        folderIds,
        nodeIds: folderIds,
      });
    },
    [restoreItems],
  );

  const confirmDelete = useCallback(
    async (items: ContentDialogItems) => {
      const folderIds = [
        ...(items.folders ?? []).map((folder) => folder.id),
        ...(items.sections ?? []).map((section) => section.id),
      ];
      const params = {
        documentIds: [] as string[],
        folderIds,
        nodeIds: folderIds,
      };
      const result = sectionDestroyRef.current
        ? await permDeleteItems(params)
        : activeFilter !== "deleted" && !hasTrashRecovery
          ? await destroyItems(params)
          : await permDeleteItems(params);
      sectionDestroyRef.current = false;
      lastTrashedFolderIdsRef.current =
        result.success && result.folderIds ? result.folderIds : folderIds;
      return result;
    },
    [activeFilter, destroyItems, hasTrashRecovery, permDeleteItems],
  );

  const trashSuccess = useCallback(async () => {
    workbenchTabs.closeTrashSelection({
      folders: (lastTrashedFolderIdsRef.current ?? []).map((id) => ({ id })),
    });
    await finishFolderMutation();
  }, [finishFolderMutation, workbenchTabs]);

  const openTrash = useCallback(
    (items: ContentDialogItems) => {
      dialogs.open({
        kind: "trash",
        items,
        isDataroom,
        onConfirm: confirmTrash,
        onSuccess: trashSuccess,
      });
    },
    [confirmTrash, dialogs, isDataroom, trashSuccess],
  );

  const openRestore = useCallback(
    (items: ContentDialogItems) => {
      dialogs.open({
        kind: "restore",
        items,
        isDataroom,
        onConfirm: confirmRestore,
        onSuccess: finishFolderMutation,
      });
    },
    [confirmRestore, dialogs, finishFolderMutation, isDataroom],
  );

  const openDelete = useCallback(
    (items: ContentDialogItems) => {
      dialogs.open({
        kind: "delete",
        items,
        isDataroom,
        onConfirm: confirmDelete,
        onSuccess: trashSuccess,
        onClose: () => {
          sectionDestroyRef.current = false;
        },
      });
    },
    [confirmDelete, dialogs, isDataroom, trashSuccess],
  );

  const openMove = useCallback(
    (items: ContentDialogItems) => {
      dialogs.open({
        kind: "move",
        items,
        isDataroom,
        scope,
        excludeFolderIds: (items.folders ?? []).map((folder) => folder.id),
        onConfirm: confirmMove,
        onSuccess: finishFolderMutation,
      });
    },
    [confirmMove, dialogs, finishFolderMutation, isDataroom, scope],
  );

  const handleMoveToTrash = useCallback(
    (folder: FolderTarget) => {
      if (!hasTrashRecovery) {
        trashGate.guard(() => undefined);
        return;
      }
      rememberFolderParents([folder]);
      openTrash({ documents: [], folders: [toSelected(folder)] });
    },
    [hasTrashRecovery, openTrash, rememberFolderParents, toSelected, trashGate],
  );

  const handleRestore = useCallback(
    (folder: FolderTarget) => {
      if (!hasTrashRecovery) {
        trashGate.guard(() => undefined);
        return;
      }
      if (
        isOrgRestoreBlocked({ scope, folderId: openFolderId, activeFilter })
      ) {
        toast.error(i18n._(restoreBlockedTitle), {
          description: i18n._(restoreBlockedDescription),
        });
        return;
      }
      rememberFolderParents([folder]);
      openRestore({
        documents: [],
        folders: [toSelected(folder)],
      });
    },
    [
      activeFilter,
      hasTrashRecovery,
      i18n,
      openFolderId,
      openRestore,
      rememberFolderParents,
      scope,
      toSelected,
      trashGate,
    ],
  );

  const handlePermanentDelete = useCallback(
    (folder: FolderTarget) => {
      if (isDataroom && activeFilter !== "deleted" && hasTrashRecovery) {
        handleMoveToTrash(folder);
        return;
      }
      if (
        activeFilter !== "deleted" &&
        !hasTrashRecovery &&
        !canPermanentDeleteInTrash
      ) {
        toast.error(t`Only admins and owners can permanently delete.`);
        return;
      }
      rememberFolderParents([folder]);
      openDelete({
        documents: [],
        folders: [toSelected(folder)],
      });
    },
    [
      activeFilter,
      canPermanentDeleteInTrash,
      handleMoveToTrash,
      hasTrashRecovery,
      isDataroom,
      openDelete,
      rememberFolderParents,
      t,
      toSelected,
    ],
  );

  const handleSectionDestroy = useCallback(
    (folder: FolderTarget) => {
      if (!canPermanentDeleteInTrash) {
        toast.error(t`Only admins and owners can permanently delete.`);
        return;
      }
      sectionDestroyRef.current = true;
      rememberFolderParents([folder]);
      const selected = toSelected(folder);
      openDelete({
        documents: [],
        folders: [],
        sections: [{ id: selected.id, name: selected.name }],
      });
    },
    [
      canPermanentDeleteInTrash,
      openDelete,
      rememberFolderParents,
      t,
      toSelected,
    ],
  );

  const handleMoveToFolder = useCallback(
    (folder: FolderTarget) => {
      openMove({
        documents: [],
        folders: [toSelected(folder)],
      });
    },
    [openMove, toSelected],
  );

  return {
    completeFolderMutation,
    handleMoveToTrash,
    handleRestore,
    handlePermanentDelete,
    handleSectionDestroy,
    handleMoveToFolder,
  };
}
