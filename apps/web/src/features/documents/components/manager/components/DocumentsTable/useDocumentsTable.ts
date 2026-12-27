"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { useAdvancedGate } from "@/features/billing";
import {
  resolveContentScope,
  useContentDialogs,
  useContentMutations,
  type ContentDialogItems,
} from "@/features/content";
import type { PreviewSelection } from "@/features/documents/shared/delivery/documentPreview.ts";
import { useFolderTree, useMoveEnabled, type TrMsg } from "@/features/folders";
import { useLinkPicker } from "@/features/links";
import { useOrgIdentity, useWorkbenchTabs } from "@/features/organization";
import { useAssignTagsFlow } from "@/features/tags";
import type { ContentFilter } from "@/lib/constants";
import type { ContentCtx } from "@/lib/constants/content";
import {
  invalidateOrgContent,
  invalidateOrgDocs,
  invalidateRoomCaches,
  invalidateRoomDocs,
} from "@/lib/query/invalidation";
import type { RoomDocument } from "@/lib/types/content";
import type { LibraryDocument } from "@/lib/types/document";

import { useActions } from "../../hooks/useActions";

export type DocumentsTableRow = LibraryDocument | RoomDocument;

/** "Create link" target: exactly one of documentId (document link) or
 * dataRoomId (whole-room link), mirroring the link model. */
interface CreateLinkTarget {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  documentType?: string | null | undefined;
  downloadOnly?: boolean | undefined;
}

/** "Add version" target for the row action host. */
interface AddVersionTarget {
  id: string;
  documentType?: string | null | undefined;
  documentContentType?: string | null | undefined;
  isAgreement?: boolean | undefined;
}

interface DocumentsTableOptions {
  documentsPerPage: number;
  organizationSlug: string;
  organizationId: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  context?: ContentCtx | undefined;
  documentsTotal: number;
  resetSelection: () => void;
}

const EMPTY_SELECTION: ContentDialogItems = { documents: [], folders: [] };

export function useDocumentsTable({
  documentsTotal,
  documentsPerPage,
  organizationSlug,
  organizationId,
  activeFilter,
  space = "library",
  context,
  resetSelection,
}: DocumentsTableOptions) {
  const { i18n } = useLingui();
  const translateMessage = useCallback<TrMsg>(
    (descriptor) => i18n._(descriptor),
    [i18n],
  );
  const isDataroom = context?.type === "dataroom";
  const canContentMove = useMoveEnabled();

  const { can } = useOrgIdentity();
  const canPermanentDeleteInTrash = space === "personal" ? true : can("admin");
  const trashGate = useAdvancedGate(organizationSlug, "trashRecovery");
  const roomsGate = useAdvancedGate(organizationSlug, "datarooms");
  const hasTrashRecovery = space === "personal" ? true : !trashGate.locked;
  const hasDatarooms = space === "personal" ? false : !roomsGate.locked;

  const [renameDocument, setRenameDocument] = useState<{
    id: string;
    name: string;
    nodeId?: string | undefined;
  } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewSelection | null>(null);
  const [shareTarget, setShareTarget] = useState<CreateLinkTarget | null>(null);
  // Sheet stays mounted (isOpen toggled) so its post-create link card,
  // rendered inside the sheet component, survives the sheet closing.
  const [shareOpen, setShareOpen] = useState(false);
  const openShare = useCallback((target: CreateLinkTarget) => {
    setShareTarget(target);
    setShareOpen(true);
  }, []);
  const [addVersionTarget, setAddVersionTarget] =
    useState<AddVersionTarget | null>(null);
  // Presets/agreements load lazily on first share; catalog store caches them.
  const { linkPresets, agreements } = useLinkPicker(
    organizationSlug,
    shareTarget !== null,
    { includeTags: false, organizationId },
  );
  const assignTagsFlow = useAssignTagsFlow(organizationSlug);
  const tagOptions = assignTagsFlow.tagOptions;
  const treeContext = useFolderTree();
  const lastMoveTargetFolderIdRef = useRef<string | null>(null);

  const dialogs = useContentDialogs();
  const [selectedItems, setSelectedItems] =
    useState<ContentDialogItems>(EMPTY_SELECTION);
  const [isTransferRoomOpen, setTransferRoomOpen] = useState(false);
  const [transferToOtherMode, setTransferToOtherMode] = useState<
    "copy" | "move"
  >("copy");
  const [addToRoomMode, setAddToRoomMode] = useState<"add" | "move">("add");
  const [isAddRoomOpen, setAddRoomOpen] = useState(false);

  const pageCount = Math.max(1, Math.ceil(documentsTotal / documentsPerPage));

  const dataroomScopeId = isDataroom ? context.dataroomId : undefined;

  const scope = useMemo(
    () =>
      resolveContentScope({
        organizationId,
        organizationSlug,
        isDataroom: Boolean(isDataroom),
        dataroomId: dataroomScopeId,
        space,
        activeFilter,
      }),
    [
      organizationId,
      organizationSlug,
      isDataroom,
      dataroomScopeId,
      space,
      activeFilter,
    ],
  );

  const {
    moveItems,
    trashItems,
    restoreItems,
    permDeleteItems,
    destroyItems,
    refreshAfterMutation,
  } = useContentMutations(scope, { treeRef: treeContext?.treeRef });

  const workbenchTabs = useWorkbenchTabs({
    activeFilter,
    dataroomId: dataroomScopeId,
    space,
  });

  const handleSuccess = useCallback(async () => {
    const folderIds = lastMoveTargetFolderIdRef.current
      ? [lastMoveTargetFolderIdRef.current]
      : undefined;
    lastMoveTargetFolderIdRef.current = null;

    await refreshAfterMutation({ includeDocuments: true, folderIds });
    resetSelection();
  }, [refreshAfterMutation, resetSelection, lastMoveTargetFolderIdRef]);

  const handleTrashSuccess = useCallback(
    async (items: ContentDialogItems) => {
      workbenchTabs.closeTrashSelection({
        documents: items.documents,
      });
      await handleSuccess();
    },
    [handleSuccess, workbenchTabs],
  );

  const confirmTrash = useCallback(
    async (items: ContentDialogItems) => {
      const nodeIds = [
        ...(items.folders ?? []).map((folder) => folder.nodeId ?? folder.id),
        ...(items.documents ?? [])
          .map((doc) => doc.nodeId)
          .filter((nodeId): nodeId is string => Boolean(nodeId)),
      ];
      return trashItems({
        documentIds: (items.documents ?? []).map((doc) => doc.id),
        folderIds: (items.folders ?? []).map((folder) => folder.id),
        ...(space === "personal" && nodeIds.length > 0 ? { nodeIds } : {}),
      });
    },
    [trashItems, space],
  );

  const confirmMove = useCallback(
    async (items: ContentDialogItems, targetFolderId: string | null = null) => {
      lastMoveTargetFolderIdRef.current = targetFolderId;
      const nodeIds = (items.documents ?? [])
        .map((doc) => doc.nodeId)
        .filter((nodeId): nodeId is string => Boolean(nodeId));
      return moveItems({
        documentIds: (items.documents ?? []).map((doc) => doc.id),
        folderIds: [],
        ...(space === "personal" && nodeIds.length > 0 ? { nodeIds } : {}),
        targetFolderId,
      });
    },
    [moveItems, space],
  );

  const confirmRestore = useCallback(
    async (items: ContentDialogItems) => {
      const nodeIds = (items.documents ?? [])
        .map((doc) => doc.nodeId)
        .filter((nodeId): nodeId is string => Boolean(nodeId));
      return restoreItems({
        documentIds: (items.documents ?? []).map((doc) => doc.id),
        folderIds: [],
        ...(space === "personal" && nodeIds.length > 0 ? { nodeIds } : {}),
      });
    },
    [restoreItems, space],
  );

  const confirmPermanentDelete = useCallback(
    async (items: ContentDialogItems) => {
      const nodeIds = (items.documents ?? [])
        .map((doc) => doc.nodeId)
        .filter((nodeId): nodeId is string => Boolean(nodeId));
      const params = {
        documentIds: (items.documents ?? []).map((doc) => doc.id),
        folderIds: [] as string[],
        ...(space === "personal" && nodeIds.length > 0 ? { nodeIds } : {}),
      };
      if (activeFilter !== "deleted" && !hasTrashRecovery) {
        return destroyItems(params);
      }
      return permDeleteItems(params);
    },
    [activeFilter, destroyItems, hasTrashRecovery, permDeleteItems, space],
  );

  const openTrash = useCallback(
    (items: ContentDialogItems) => {
      dialogs.open({
        kind: "trash",
        items,
        isDataroom,
        onConfirm: confirmTrash,
        onSuccess: (dialogItems) => handleTrashSuccess(dialogItems),
      });
    },
    [confirmTrash, dialogs, handleTrashSuccess, isDataroom],
  );

  const openRestore = useCallback(
    (items: ContentDialogItems) => {
      dialogs.open({
        kind: "restore",
        items,
        isDataroom,
        onConfirm: confirmRestore,
        onSuccess: () => handleSuccess(),
      });
    },
    [confirmRestore, dialogs, handleSuccess, isDataroom],
  );

  const openDelete = useCallback(
    (items: ContentDialogItems) => {
      dialogs.open({
        kind: "delete",
        items,
        isDataroom,
        onConfirm: confirmPermanentDelete,
        onSuccess: (dialogItems) => handleTrashSuccess(dialogItems),
      });
    },
    [confirmPermanentDelete, dialogs, handleTrashSuccess, isDataroom],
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
        onSuccess: () => handleSuccess(),
      });
    },
    [confirmMove, dialogs, handleSuccess, isDataroom, scope],
  );

  const documentActions = useActions({
    organizationSlug,
    organizationId,
    activeFilter,
    isDataroom,
    scope,
    context,
    setSelectedItems,
    openTrash,
    openRestore,
    openDelete,
    openMove,
    openLinkedRooms: dialogs.openLinkedRooms,
    setAddRoomOpen,
    setAddToRoomMode,
    hasTrashRecovery,
    canPermanentDelete: canPermanentDeleteInTrash,
    onTrashLocked: () => trashGate.guard(() => undefined),
    guardRooms: roomsGate.guard,
    onClearSelection: resetSelection,
  });

  const startRoomTransfer = useCallback(
    (mode: "copy" | "move", document: DocumentsTableRow) => {
      roomsGate.guard(() => {
        setSelectedItems({
          documents: [{ id: document.id, name: document.name }],
          folders: [],
        });
        setTransferToOtherMode(mode);
        setTransferRoomOpen(true);
      });
    },
    [roomsGate],
  );

  const handleDocAssignTags = useCallback(
    (document: DocumentsTableRow) => {
      const roomNodeId =
        isDataroom && "nodeId" in document ? document.nodeId : undefined;
      const contentType = roomNodeId ? "dataroomDocument" : "document";
      const targetId = roomNodeId ?? document.id;
      void assignTagsFlow.openSingle({
        contentType,
        id: targetId,
        itemLabel: document.name,
        nodeId:
          "nodeId" in document && typeof document.nodeId === "string"
            ? document.nodeId
            : undefined,
      });
    },
    [assignTagsFlow, isDataroom],
  );

  return {
    context,
    space,
    translateMessage,
    isDataroom,
    canContentMove,
    canPermanentDeleteInTrash,
    trashGate,
    roomsGate,
    hasTrashRecovery,
    hasDatarooms,
    renameDocument,
    setRenameDocument,
    previewDoc,
    setPreviewDoc,
    shareTarget,
    setShareTarget,
    shareOpen,
    setShareOpen,
    openShare,
    linkPresets,
    agreements,
    addVersionTarget,
    setAddVersionTarget,
    assignTagsFlow,
    tagOptions,
    treeContext,
    selectedItems,
    setSelectedItems,
    isTransferRoomOpen,
    setTransferRoomOpen,
    transferToOtherMode,
    setTransferToOtherMode,
    addToRoomMode,
    setAddToRoomMode,
    isAddRoomOpen,
    setAddRoomOpen,
    pageCount,
    dataroomScopeId,
    scope,
    workbenchTabs,
    documentActions,
    startRoomTransfer,
    handleDocAssignTags,
    handleSuccess,
    invalidateOrgDocs,
    invalidateRoomDocs,
    invalidateOrgContent,
    invalidateRoomCaches,
  };
}
