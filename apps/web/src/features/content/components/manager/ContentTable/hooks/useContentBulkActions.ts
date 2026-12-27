"use client";

import { useCallback, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { useContentMutations } from "@/features/content/hooks/folder/useContentMutations";
import type {
  ContentNodeDocumentRow,
  ContentNodeRow,
} from "@/features/content/server/queries/shared/contentNodes";
import type { ContentDialogItems } from "@/features/content/shared/dialogs/types";
import { useContentDialogs } from "@/features/content/shared/dialogs/useContentDialogs";
import {
  isOrgRestoreBlocked,
  restoreBlockedDescription,
  restoreBlockedTitle,
} from "@/features/content/shared/folder/index.ts";
import {
  isPersonalScope,
  type ContentScope,
} from "@/features/content/shared/folder/scope.ts";
import { moveNodesAcrossSpaces } from "@/features/content/shared/nodes/service/helpers/restMutations.ts";
import {
  folderLikeIds,
  libraryNodeIds,
  libraryVisibleDocs,
  nextLibraryVisible,
  splitContentRows,
  topmostSelectionRows,
  type ContentTableSelection,
} from "@/features/content/shared/tables/selection/contentSelection.ts";
import { useWorkbenchTabs } from "@/features/organization";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";
import { setLibraryVisible } from "@/lib/actions/libraryVisible";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import type { ContentFilter } from "@/lib/constants";
import {
  BULK_SELECTION_LIMIT,
  bulkSelectionLimitError,
} from "@/lib/utils/bulkLimits";

export { splitContentRows };

interface TrashClearResult {
  success: boolean;
  error?: string | undefined;
  completed: number;
  completedNodeIds?: string[] | undefined;
  total: number;
}

interface ContentBulkActionsOptions {
  scope: ContentScope;
  activeFilter: ContentFilter;
  isDataroom: boolean;
  dataroomId?: string | undefined;
  hasTrashRecovery: boolean;
  canPermanentDeleteInTrash: boolean;
  onTrashLocked: () => void;
  onSuccess: (folderIds?: string[]) => Promise<void> | void;
  /** Archived room: every bulk begin no-ops. */
  readOnly?: boolean | undefined;
}

function toSelection(items: ContentDialogItems): ContentTableSelection {
  return {
    documents: (items.documents ?? []).map((doc) => ({
      id: doc.id,
      name: doc.name,
      nodeId: doc.nodeId ?? doc.id,
    })),
    folders: (items.folders ?? []).map((folder) => ({
      id: folder.id,
      name: folder.name,
      nodeId: folder.nodeId ?? folder.id,
      documentsCount: folder.documentsCount,
      foldersCount: folder.foldersCount,
    })),
    sections: (items.sections ?? []).map((section) => ({
      id: section.id,
      name: section.name,
      nodeId: section.nodeId ?? section.id,
    })),
  };
}

/** SECTION rows are permanently deleted, never trashed. */
export function useContentBulkActions({
  scope,
  activeFilter,
  isDataroom,
  dataroomId,
  hasTrashRecovery,
  canPermanentDeleteInTrash,
  onTrashLocked,
  onSuccess,
  readOnly = false,
}: ContentBulkActionsOptions) {
  const { t, i18n } = useLingui();
  const openFolderId = useOpenFolderId();
  const {
    moveItems,
    trashItems,
    restoreItems,
    permDeleteItems,
    destroyItems,
    refreshAfterMutation,
  } = useContentMutations(scope);
  const workbenchTabs = useWorkbenchTabs({
    activeFilter,
    dataroomId,
    space: isPersonalScope(scope) ? "personal" : "library",
  });
  const dialogs = useContentDialogs();
  /** Route confirm to destroy (section headers). */
  const sectionDestroyRef = useRef(false);

  const handleSuccess = useCallback(
    async (folderIds?: string[]) => {
      await refreshAfterMutation({ includeDocuments: true, folderIds });
      await onSuccess(folderIds);
    },
    [onSuccess, refreshAfterMutation],
  );

  const checkLimit = useCallback(
    (rows: ContentNodeRow[]) => {
      const docs = rows.filter((r) => r.kind === "document").length;
      const folders = rows.filter((r) => r.kind === "folder").length;
      const sections = rows.filter((r) => r.kind === "section").length;
      const err = bulkSelectionLimitError(docs, folders + sections);
      if (err) {
        toast.error(t`Select up to ${BULK_SELECTION_LIMIT} items at a time.`);
      }
      return !err;
    },
    [t],
  );

  // On partial failure the open dialog retries only the failed remainder
  // (completed items would 404 on replay: already moved/trashed/restored).
  const narrowDialogToFailed = useCallback(
    (selection: ContentTableSelection, completedNodeIds: string[]) => {
      if (completedNodeIds.length === 0) return;
      const done = new Set(completedNodeIds);
      dialogs.replaceItems({
        documents: selection.documents.filter((d) => !done.has(d.nodeId)),
        folders: selection.folders.filter((f) => !done.has(f.nodeId)),
        sections: selection.sections.filter((s) => !done.has(s.nodeId)),
      });
    },
    [dialogs],
  );

  // Close tabs for everything a destructive batch actually committed,
  // including partial batches (completed subset) and permanent deletes.
  const closeTabsForCompleted = useCallback(
    (selection: ContentTableSelection, completedNodeIds?: string[]) => {
      const done = completedNodeIds ? new Set(completedNodeIds) : null;
      const keep = (nodeId: string) => done === null || done.has(nodeId);
      workbenchTabs.closeTrashSelection({
        documents: selection.documents.filter((d) => keep(d.nodeId)),
        folders: [
          ...selection.folders.filter((f) => keep(f.nodeId)),
          ...selection.sections.filter((s) => keep(s.nodeId)),
        ],
      });
    },
    [workbenchTabs],
  );

  const confirmTrash = useCallback(
    async (items: ContentDialogItems) => {
      const selection = toSelection(items);
      const result = await trashItems({
        documentIds: selection.documents.map((doc) => doc.id),
        folderIds: selection.folders.map((folder) => folder.id),
        nodeIds: [
          ...selection.folders.map((folder) => folder.nodeId),
          ...selection.documents.map((doc) => doc.nodeId),
        ],
      });
      if (result.success) {
        // Expand to the full trashed subtree so descendant folder tabs close too.
        workbenchTabs.closeTrashSelection({
          documents: selection.documents,
          folders: (
            result.folderIds ?? selection.folders.map((folder) => folder.id)
          ).map((id) => ({ id })),
        });
        await handleSuccess(
          result.folderIds ?? selection.folders.map((folder) => folder.id),
        );
      } else if ((result.completedNodeIds?.length ?? 0) > 0) {
        // Partial batch: refresh what did commit so the table stops lying.
        closeTabsForCompleted(selection, result.completedNodeIds);
        await handleSuccess(result.completedNodeIds);
        narrowDialogToFailed(selection, result.completedNodeIds ?? []);
      }
      return result;
    },
    [
      closeTabsForCompleted,
      handleSuccess,
      narrowDialogToFailed,
      trashItems,
      workbenchTabs,
    ],
  );

  const confirmRestore = useCallback(
    async (items: ContentDialogItems) => {
      const selection = toSelection(items);
      const result = await restoreItems({
        documentIds: selection.documents.map((doc) => doc.id),
        folderIds: selection.folders.map((folder) => folder.id),
        nodeIds: [
          ...selection.folders.map((folder) => folder.nodeId),
          ...selection.documents.map((doc) => doc.nodeId),
        ],
      });
      if (result.success) {
        await handleSuccess(selection.folders.map((folder) => folder.id));
      } else if ((result.completedNodeIds?.length ?? 0) > 0) {
        await handleSuccess(result.completedNodeIds);
        narrowDialogToFailed(selection, result.completedNodeIds ?? []);
      }
      return result;
    },
    [handleSuccess, narrowDialogToFailed, restoreItems],
  );

  const confirmPermanentDelete = useCallback(
    async (items: ContentDialogItems) => {
      const selection = toSelection(items);
      const params = {
        documentIds: selection.documents.map((doc) => doc.id),
        folderIds: folderLikeIds(selection),
        nodeIds: libraryNodeIds(selection),
      };
      const mixedWithSections =
        selection.sections.length > 0 &&
        (selection.documents.length > 0 || selection.folders.length > 0);
      if (!mixedWithSections) {
        const result = sectionDestroyRef.current
          ? await permDeleteItems(params)
          : activeFilter !== "deleted" && !hasTrashRecovery
            ? await destroyItems(params)
            : await permDeleteItems(params);
        sectionDestroyRef.current = false;
        if (result.success) {
          closeTabsForCompleted(selection);
          await handleSuccess(folderLikeIds(selection));
        } else if ((result.completedNodeIds?.length ?? 0) > 0) {
          closeTabsForCompleted(selection, result.completedNodeIds);
          await handleSuccess(result.completedNodeIds);
          narrowDialogToFailed(selection, result.completedNodeIds ?? []);
        }
        return result;
      }
      // Mixed batch: sections destroy directly; docs/folders go trash-then-destroy when not already
      // trashed. Either endpoint alone would fail the other half.
      sectionDestroyRef.current = false;
      const restParams = {
        documentIds: params.documentIds,
        folderIds: selection.folders.map((folder) => folder.id),
        nodeIds: [
          ...selection.folders.map((folder) => folder.nodeId),
          ...selection.documents.map((doc) => doc.nodeId),
        ],
      };
      const sectionParams = {
        documentIds: [] as string[],
        folderIds: selection.sections.map((section) => section.id),
        nodeIds: selection.sections.map((section) => section.nodeId),
      };
      const rest =
        activeFilter !== "deleted"
          ? await destroyItems(restParams)
          : await permDeleteItems(restParams);
      const sectionsResult = await permDeleteItems(sectionParams);
      const completedNodeIds = [
        ...(rest.completedNodeIds ?? []),
        ...(sectionsResult.completedNodeIds ?? []),
      ];
      const failedNodeIds = [
        ...(rest.failedNodeIds ?? []),
        ...(sectionsResult.failedNodeIds ?? []),
      ];
      const success = rest.success && sectionsResult.success;
      const result = {
        success,
        completedNodeIds,
        failedNodeIds,
        error: success ? undefined : (rest.error ?? sectionsResult.error),
      };
      if (success) {
        closeTabsForCompleted(selection);
        await handleSuccess(folderLikeIds(selection));
      } else if (completedNodeIds.length > 0) {
        closeTabsForCompleted(selection, completedNodeIds);
        await handleSuccess(completedNodeIds);
        narrowDialogToFailed(selection, completedNodeIds);
      }
      return result;
    },
    [
      activeFilter,
      closeTabsForCompleted,
      destroyItems,
      handleSuccess,
      hasTrashRecovery,
      narrowDialogToFailed,
      permDeleteItems,
    ],
  );

  const confirmMove = useCallback(
    async (items: ContentDialogItems, targetFolderId: string | null = null) => {
      const selection = toSelection(items);
      const result = await moveItems({
        documentIds: selection.documents.map((doc) => doc.id),
        folderIds: folderLikeIds(selection),
        nodeIds: libraryNodeIds(selection),
        targetFolderId,
      });
      if (result.success) {
        await handleSuccess(targetFolderId ? [targetFolderId] : undefined);
      } else if ((result.completedNodeIds?.length ?? 0) > 0) {
        await handleSuccess(result.completedNodeIds);
        narrowDialogToFailed(selection, result.completedNodeIds ?? []);
      }
      return result;
    },
    [handleSuccess, moveItems, narrowDialogToFailed],
  );

  const confirmMoveAcrossSpaces = useCallback(
    async (items: ContentDialogItems) => {
      const selection = toSelection(items);
      const personal = isPersonalScope(scope);
      const nodeIds = [
        ...selection.folders.map((folder) => folder.nodeId),
        ...selection.documents.map((doc) => doc.nodeId),
      ];
      const result = await moveNodesAcrossSpaces(
        nodeIds,
        personal ? "personal" : "library",
        msgTr(i18n),
      );
      if (result.success) {
        await handleSuccess(selection.folders.map((folder) => folder.id));
      } else if ((result.completedNodeIds?.length ?? 0) > 0) {
        await handleSuccess(result.completedNodeIds);
        narrowDialogToFailed(selection, result.completedNodeIds ?? []);
      }
      return result;
    },
    [handleSuccess, i18n, narrowDialogToFailed, scope],
  );

  const confirmSetLibraryVisible = useCallback(
    async (items: ContentDialogItems, libraryVisible: boolean) => {
      const docs = items.documents ?? [];
      const outcomes = await mapWithConcurrency(docs, 8, async (doc) => {
        const result = await setLibraryVisible({
          documentId: doc.id,
          libraryVisible,
          organizationId: scope.organizationId,
        });
        return { id: doc.id, success: result.success, error: result.error };
      });
      const completed = outcomes
        .filter((outcome) => outcome.success)
        .map((outcome) => outcome.id);
      const failed = outcomes
        .filter((outcome) => !outcome.success)
        .map((outcome) => outcome.id);
      const firstError = outcomes.find((outcome) => !outcome.success)?.error;
      const success = failed.length === 0;
      if (success || completed.length > 0) {
        await handleSuccess();
      }
      const failedCount = failed.length;
      const totalCount = docs.length;
      const firstErrorText = firstError ?? "";
      return {
        success,
        error: success
          ? undefined
          : completed.length === 0
            ? (firstError ?? t`Failed to update documents`)
            : t`${failedCount} of ${totalCount} documents failed. ${firstErrorText}`.trim(),
      };
    },
    [handleSuccess, scope, t],
  );

  const beginBulkTrash = useCallback(
    (rows: ContentNodeRow[]) => {
      if (readOnly) return;
      if (rows.length === 0) return;
      if (!checkLimit(topmostSelectionRows(rows))) return;
      const { documents, folders, sections } = splitContentRows(
        topmostSelectionRows(rows),
      );

      if (
        sections.length > 0 &&
        documents.length === 0 &&
        folders.length === 0
      ) {
        if (!canPermanentDeleteInTrash) {
          toast.error(t`Only admins and owners can permanently delete.`);
          return;
        }
        sectionDestroyRef.current = true;
        dialogs.open({
          kind: "delete",
          items: { sections },
          isDataroom,
          onConfirm: confirmPermanentDelete,
          onClose: () => {
            sectionDestroyRef.current = false;
          },
        });
        return;
      }

      if (sections.length > 0) {
        toast.message(
          t`Sections are deleted permanently - deselect them to move only folders/documents to trash.`,
        );
      }

      const docRows = rows.filter(
        (r): r is ContentNodeDocumentRow => r.kind === "document",
      );
      const linked = docRows.filter((docRow) => docRow.datarooms.length > 0);
      if (linked.length > 0 && !isDataroom) {
        const seen = new Set<string>();
        const rooms: Array<{ id: string; name: string }> = [];
        for (const row of linked) {
          for (const d of row.datarooms) {
            if (seen.has(d.id)) continue;
            seen.add(d.id);
            rooms.push({ id: d.id, name: d.name });
          }
        }
        const names = linked.map((r) => r.name).join(", ");
        const belongsTo = linked.length === 1 ? t`belongs` : t`belong`;
        const pronoun = linked.length === 1 ? t`it` : t`them`;
        const roomWord = rooms.length > 1 ? t`datarooms` : t`dataroom`;
        dialogs.openLinkedRooms({
          title: t`Cannot delete documents from dataroom`,
          description: t`${names} ${belongsTo} to ${roomWord}. Please delete ${pronoun} from the ${roomWord} first.`,
          datarooms: rooms,
        });
        return;
      }
      if (!hasTrashRecovery) {
        onTrashLocked();
        return;
      }
      if (documents.length === 0 && folders.length === 0) return;
      dialogs.open({
        kind: "trash",
        items: { documents, folders },
        isDataroom,
        onConfirm: confirmTrash,
      });
    },
    [
      canPermanentDeleteInTrash,
      checkLimit,
      confirmPermanentDelete,
      confirmTrash,
      dialogs,
      hasTrashRecovery,
      isDataroom,
      onTrashLocked,
      readOnly,
      t,
    ],
  );

  const beginBulkRestore = useCallback(
    (rows: ContentNodeRow[]) => {
      if (readOnly) return;
      if (rows.length === 0) return;
      if (!checkLimit(topmostSelectionRows(rows))) return;
      if (!hasTrashRecovery) {
        onTrashLocked();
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
      const { documents, folders, sections } = splitContentRows(
        topmostSelectionRows(rows),
      );
      if (sections.length > 0) {
        toast.message(
          t`Sections cannot be restored - delete them permanently instead.`,
        );
      }
      if (documents.length === 0 && folders.length === 0) return;
      dialogs.open({
        kind: "restore",
        items: { documents, folders },
        isDataroom,
        onConfirm: confirmRestore,
      });
    },
    [
      activeFilter,
      checkLimit,
      confirmRestore,
      dialogs,
      hasTrashRecovery,
      i18n,
      isDataroom,
      onTrashLocked,
      openFolderId,
      readOnly,
      scope,
      t,
    ],
  );

  const beginBulkPermanentDelete = useCallback(
    (rows: ContentNodeRow[]) => {
      if (readOnly) return;
      if (rows.length === 0) return;
      if (!checkLimit(topmostSelectionRows(rows))) return;
      const { documents, folders, sections } = splitContentRows(
        topmostSelectionRows(rows),
      );
      const onlySections =
        sections.length > 0 && documents.length === 0 && folders.length === 0;

      if (onlySections) {
        if (!canPermanentDeleteInTrash) {
          toast.error(t`Only admins and owners can permanently delete.`);
          return;
        }
        sectionDestroyRef.current = true;
        dialogs.open({
          kind: "delete",
          items: { sections },
          isDataroom,
          onConfirm: confirmPermanentDelete,
          onClose: () => {
            sectionDestroyRef.current = false;
          },
        });
        return;
      }

      if (isDataroom && activeFilter !== "deleted" && hasTrashRecovery) {
        if (sections.length > 0) {
          toast.message(
            t`Sections are deleted permanently - deselect them to move only folders/documents to trash.`,
          );
        }
        beginBulkTrash(rows.filter((r) => r.kind !== "section"));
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
      if (!canPermanentDeleteInTrash && sections.length > 0) {
        toast.error(t`Only admins and owners can permanently delete.`);
        return;
      }
      sectionDestroyRef.current = sections.length > 0;
      dialogs.open({
        kind: "delete",
        items: { documents, folders, sections },
        isDataroom,
        onConfirm: confirmPermanentDelete,
        onClose: () => {
          sectionDestroyRef.current = false;
        },
      });
    },
    [
      activeFilter,
      beginBulkTrash,
      canPermanentDeleteInTrash,
      checkLimit,
      confirmPermanentDelete,
      dialogs,
      hasTrashRecovery,
      isDataroom,
      readOnly,
      t,
    ],
  );

  const beginBulkMoveToFolder = useCallback(
    (rows: ContentNodeRow[]) => {
      if (readOnly) return;
      if (rows.length === 0) return;
      if (!checkLimit(topmostSelectionRows(rows))) return;
      const { documents, folders, sections } = splitContentRows(
        topmostSelectionRows(rows),
      );
      dialogs.open({
        kind: "move",
        items: { documents, folders, sections },
        isDataroom,
        scope,
        excludeFolderIds: [
          ...folders.map((folder) => folder.id),
          ...sections.map((section) => section.id),
        ],
        onConfirm: confirmMove,
      });
    },
    [checkLimit, confirmMove, dialogs, isDataroom, readOnly, scope],
  );

  const beginBulkMoveAcrossSpaces = useCallback(
    (rows: ContentNodeRow[]) => {
      if (readOnly || isDataroom || rows.length === 0) return;
      if (!checkLimit(topmostSelectionRows(rows))) return;
      const { documents, folders, sections } = splitContentRows(
        topmostSelectionRows(rows),
      );
      if (sections.length > 0) {
        toast.message(
          t`Sections cannot move across spaces - deselect them to move only folders/documents.`,
        );
      }
      if (documents.length === 0 && folders.length === 0) return;
      dialogs.open({
        kind: "move-across-spaces",
        toSpace: isPersonalScope(scope) ? "library" : "personal",
        items: { documents, folders },
        isDataroom,
        onConfirm: confirmMoveAcrossSpaces,
      });
    },
    [
      checkLimit,
      confirmMoveAcrossSpaces,
      dialogs,
      isDataroom,
      readOnly,
      scope,
      t,
    ],
  );

  const beginBulkSetLibraryVisible = useCallback(
    (rows: ContentNodeRow[]) => {
      if (readOnly) return;
      const eligible = libraryVisibleDocs(rows, isDataroom);
      if (eligible.length === 0) return;
      if (!checkLimit(eligible)) return;
      const libraryVisible = nextLibraryVisible(eligible);
      dialogs.open({
        kind: "library-visible",
        libraryVisible,
        items: {
          documents: eligible.map((r) => ({
            id: r.documentId,
            name: r.name,
            nodeId: r.nodeId,
          })),
        },
        isDataroom,
        onConfirm: (items) => confirmSetLibraryVisible(items, libraryVisible),
      });
    },
    [checkLimit, confirmSetLibraryVisible, dialogs, isDataroom, readOnly],
  );

  /** Restore-all / Empty-trash over the fetched folder trash listing. */
  const clearTrashRows = useCallback(
    async (
      rows: ContentNodeRow[],
      mode: "restore-all" | "empty",
    ): Promise<TrashClearResult> => {
      if (readOnly) {
        return { success: false, completed: 0, total: rows.length };
      }
      const effectiveRows = topmostSelectionRows(rows);
      const restoreRows =
        mode === "restore-all"
          ? effectiveRows.filter((r) => r.kind !== "section")
          : effectiveRows;
      const total = restoreRows.length;
      if (total === 0) return { success: true, completed: 0, total: 0 };
      if (mode === "restore-all") {
        if (!hasTrashRecovery) {
          onTrashLocked();
          return { success: false, completed: 0, total };
        }
        if (
          isOrgRestoreBlocked({ scope, folderId: openFolderId, activeFilter })
        ) {
          toast.error(i18n._(restoreBlockedTitle), {
            description: i18n._(restoreBlockedDescription),
          });
          return { success: false, completed: 0, total };
        }
      }
      // Chunked at the bulk limit: sequential confirms of <=500 rows each.
      const completedNodeIds: string[] = [];
      let firstError: string | undefined;
      let allSuccess = true;
      for (let i = 0; i < restoreRows.length; i += BULK_SELECTION_LIMIT) {
        const chunk = splitContentRows(
          restoreRows.slice(i, i + BULK_SELECTION_LIMIT),
        );
        const result =
          mode === "restore-all"
            ? await confirmRestore({
                documents: chunk.documents,
                folders: chunk.folders,
              })
            : await confirmPermanentDelete({
                documents: chunk.documents,
                folders: chunk.folders,
                sections: chunk.sections,
              });
        if (result.completedNodeIds) {
          completedNodeIds.push(...result.completedNodeIds);
        }
        if (!result.success) {
          allSuccess = false;
          firstError ??= result.error;
        }
      }
      return {
        success: allSuccess,
        error: firstError,
        completed: completedNodeIds.length,
        completedNodeIds,
        total,
      };
    },
    [
      activeFilter,
      confirmPermanentDelete,
      confirmRestore,
      hasTrashRecovery,
      i18n,
      onTrashLocked,
      openFolderId,
      readOnly,
      scope,
    ],
  );

  return {
    beginBulkTrash,
    beginBulkRestore,
    beginBulkPermanentDelete,
    beginBulkMoveToFolder,
    beginBulkMoveAcrossSpaces,
    beginBulkSetLibraryVisible,
    checkLimit,
    clearTrashRows,
  };
}
