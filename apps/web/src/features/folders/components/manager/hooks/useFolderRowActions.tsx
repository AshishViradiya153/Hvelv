"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { useAdvancedGate, useDocCapGate } from "@/features/billing";
import {
  resolveContentScope,
  useContentDialogs,
  useContentMutations,
  useCreateSection,
} from "@/features/content";
import { useOrgIdentity, useWorkbenchTabs } from "@/features/organization";
import { useAssignTagsFlow } from "@/features/tags";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";
import type { ContentFilter } from "@/lib/constants";
import type { LibraryFolder, RoomFolder } from "@/lib/types/content";

import { useFolderTree } from "../tree/Context";
import { FolderRowActionDialogs } from "./FolderRowActionDialogs";
import { useFolderActionDispatch } from "./useFolderActionDispatch";
import { useFolderActionOptions } from "./useFolderActionOptions";
import { useFolderDialogs, type FolderTarget } from "./useFolderDialogs";
import { useFolderDownload } from "./useFolderDownload";
import { useFolderMutationDialogs } from "./useFolderMutationDialogs";
import { useFolderSelectionTracking } from "./useFolderSelectionTracking";

type TableFolder = LibraryFolder | RoomFolder;

interface FolderRowActionsOptions {
  organizationSlug: string;
  organizationId: string;
  activeFilter: ContentFilter;
  isDataroom: boolean;
  dataroomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  onClearSelection?: (() => void) | undefined;
  /** Host renders the create-link sheet; without it the option hides. */
  onCreateLink?: ((folder: FolderTarget) => void) | undefined;
  /** Archived-room read-only: hides create/upload row options. */
  readOnly?: boolean | undefined;
  /** Shared tags flow (host renders the single dialog host). */
  assignTagsFlow?: ReturnType<typeof useAssignTagsFlow> | undefined;
}

export function useFolderRowActions({
  organizationSlug,
  organizationId,
  activeFilter,
  isDataroom,
  dataroomId,
  space = "library",
  onClearSelection,
  onCreateLink,
  readOnly = false,
  assignTagsFlow: sharedAssignTagsFlow,
}: FolderRowActionsOptions) {
  const { i18n } = useLingui();
  // msgTr caches per i18n instance, so the translator stays stable while mounted.
  const translateMessage = msgTr(i18n);
  const openFolderId = useOpenFolderId();
  const { createSection } = useCreateSection({
    organizationSlug,
    dataRoomId: dataroomId,
  });
  const treeContext = useFolderTree();
  const treeRef = treeContext?.treeRef;

  const scope = useMemo(
    () =>
      resolveContentScope({
        organizationId,
        organizationSlug,
        isDataroom,
        dataroomId,
        space,
        activeFilter,
      }),
    [
      activeFilter,
      dataroomId,
      isDataroom,
      organizationId,
      organizationSlug,
      space,
    ],
  );

  const mutations = useContentMutations(scope, { treeRef });

  const { can } = useOrgIdentity();
  const canPermanentDeleteInTrash = space === "personal" ? true : can("admin");
  const trashGate = useAdvancedGate(organizationSlug, "trashRecovery");
  const roomsGate = useAdvancedGate(organizationSlug, "datarooms");
  const docCap = useDocCapGate({
    organizationSlug,
    dataRoomId: dataroomId,
    enabled: Boolean(organizationSlug) && activeFilter !== "deleted",
  });
  const hasTrashRecovery = space === "personal" ? true : !trashGate.locked;
  const hasDatarooms = !roomsGate.locked;

  const folderDialogs = useFolderDialogs();
  const {
    folderToCreateIn,
    setFolderToCreateIn,
    setSourceFolder,
    setCreateRoomOpen,
    setSelectedItems,
    setAddRoomOpen,
    setAddToRoomMode,
    setTransferRoomOpen,
    setTransferToOtherMode,
  } = folderDialogs;
  const dialogs = useContentDialogs();
  const ownAssignTagsFlow = useAssignTagsFlow(organizationSlug);
  const assignTagsFlow = sharedAssignTagsFlow ?? ownAssignTagsFlow;

  const workbenchTabs = useWorkbenchTabs({
    activeFilter,
    dataroomId,
    space,
  });

  const download = useFolderDownload({
    isDataroom,
    dataroomId,
    organizationSlug,
    space,
  });

  const { getTreeActionOptions, getRowActionOptions } = useFolderActionOptions({
    activeFilter,
    isDataroom,
    space,
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    hasDatarooms,
    translate: translateMessage,
    onCreateLink,
    readOnly,
    docCapDataReady: docCap.dataReady,
  });

  const {
    toSelected,
    rememberFolderParents,
    recordMoveTargetFolderId,
    consumeMutationFolderIds,
  } = useFolderSelectionTracking();

  const {
    completeFolderMutation,
    handleMoveToTrash,
    handleRestore,
    handlePermanentDelete,
    handleSectionDestroy,
    handleMoveToFolder,
  } = useFolderMutationDialogs({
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
  });

  const { handleFolderAction, handleAssignTags } = useFolderActionDispatch({
    assignTagsFlow,
    createSection,
    docCap,
    folderDialogs,
    handleMoveToFolder,
    handleMoveToTrash,
    handlePermanentDelete,
    handleRestore,
    isDataroom,
    onClearSelection,
    onCreateLink,
    openFolderId,
    readOnly,
    refreshAfterMutation: mutations.refreshAfterMutation,
    roomsGate,
    setDownloadTarget: download.setDownloadTarget,
    space,
    toSelected,
  });

  const beginBulkCreateDataroom = useCallback(
    (folder: TableFolder) => {
      roomsGate.guard(() => {
        setSourceFolder(folder);
        setCreateRoomOpen(true);
      });
    },
    [roomsGate, setSourceFolder, setCreateRoomOpen],
  );

  const createParentFolderId = folderToCreateIn?.id ?? null;
  const closeCreateDialog = useCallback(
    () => setFolderToCreateIn(null),
    [setFolderToCreateIn],
  );
  const onTrashLocked = useCallback(
    () => trashGate.guard(() => undefined),
    [trashGate],
  );

  const folderRowActionDialogs = (
    <FolderRowActionDialogs
      folderDialogs={folderDialogs}
      organizationSlug={organizationSlug}
      organizationId={organizationId}
      activeFilter={activeFilter}
      isDataroom={isDataroom}
      dataroomId={dataroomId}
      space={space}
      onClearSelection={onClearSelection}
      openFolderId={openFolderId}
      treeRef={treeRef}
      download={download}
      assignTagsFlow={assignTagsFlow}
      sharedAssignTagsFlow={sharedAssignTagsFlow}
      contentDialogs={dialogs}
      trashGateLimit={trashGate.LimitDialog}
      roomsGateLimit={roomsGate.LimitDialog}
      docCapLimit={docCap.LimitDialog}
      completeFolderMutation={completeFolderMutation}
      workbenchTabs={workbenchTabs}
    />
  );

  const bag = useMemo(() => {
    return {
      getTreeActionOptions,
      getRowActionOptions,
      handleFolderAction,
      handleSectionDestroy,
      createSection,
      isCreateFolderOpen: folderToCreateIn !== null,
      createParentFolderId,
      closeCreateDialog,
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      hasDatarooms,
      readOnly,
      docCapDataReady: docCap.dataReady,
      onTrashLocked,
      guardRooms: roomsGate.guard,
      beginBulkCreateDataroom,
      handleAssignTags,
      setSelectedItems,
      setAddRoomOpen,
      setAddToRoomMode,
      setTransferRoomOpen,
      setTransferToOtherMode,
    };
  }, [
    beginBulkCreateDataroom,
    canPermanentDeleteInTrash,
    closeCreateDialog,
    createParentFolderId,
    createSection,
    folderToCreateIn,
    getRowActionOptions,
    getTreeActionOptions,
    handleAssignTags,
    handleFolderAction,
    handleSectionDestroy,
    hasDatarooms,
    hasTrashRecovery,
    docCap.dataReady,
    onTrashLocked,
    readOnly,
    roomsGate.guard,
    setAddToRoomMode,
    setAddRoomOpen,
    setTransferRoomOpen,
    setSelectedItems,
    setTransferToOtherMode,
  ]);

  // Dialogs element renders fresh each commit (no ref lag).
  return { ...bag, folderRowActionDialogs };
}
