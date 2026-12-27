"use client";

import { useCallback, useContext } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { ActivateUppyContext } from "@/components/providers/ActivateUppyContext";
import type { AdvancedGate, useDocCapGate } from "@/features/billing";
import {
  moveNodesAcrossSpaces,
  setSectionInsertIntent,
  type useContentMutations,
  type useCreateSection,
} from "@/features/content";
import type { useAssignTagsFlow } from "@/features/tags";
import { useUppy } from "@/hooks/upload/uppyContext";

import {
  getTotalDocumentCount,
  getTotalFolderCount,
} from "../table/foldersTableHelpers";
import {
  isTreeFolder,
  type FolderTarget,
  type useFolderDialogs,
} from "./useFolderDialogs";

interface UseFolderActionDispatchOptions {
  assignTagsFlow: ReturnType<typeof useAssignTagsFlow>;
  createSection: ReturnType<typeof useCreateSection>["createSection"];
  docCap: ReturnType<typeof useDocCapGate>;
  folderDialogs: ReturnType<typeof useFolderDialogs>;
  handleMoveToFolder: (folder: FolderTarget) => void;
  handleMoveToTrash: (folder: FolderTarget) => void;
  handlePermanentDelete: (folder: FolderTarget) => void;
  handleRestore: (folder: FolderTarget) => void;
  isDataroom: boolean;
  onClearSelection?: (() => void) | undefined;
  onCreateLink?: ((folder: FolderTarget) => void) | undefined;
  openFolderId: string | null;
  readOnly: boolean;
  refreshAfterMutation: ReturnType<
    typeof useContentMutations
  >["refreshAfterMutation"];
  roomsGate: AdvancedGate;
  setDownloadTarget: (folder: FolderTarget | null) => void;
  space: "library" | "personal";
  toSelected: (folder: FolderTarget) => { id: string; name: string };
}

/** The row action switch plus the handlers only it (and the bag) consumes. */
export function useFolderActionDispatch({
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
  refreshAfterMutation,
  roomsGate,
  setDownloadTarget,
  space,
  toSelected,
}: UseFolderActionDispatchOptions) {
  const { t, i18n } = useLingui();
  // msgTr caches per i18n instance, so the translator stays stable while mounted.
  const translateMessage = msgTr(i18n);
  const { openUploadModal } = useUppy();
  const activateUppy = useContext(ActivateUppyContext);

  const {
    setAddRoomOpen,
    setAddToRoomMode,
    setCreateInTableFolder,
    setCreateIntoSectionId,
    setCreateRoomOpen,
    setFolderToCreateIn,
    setFolderToRename,
    setRenameOpen,
    setSelectedItems,
    setSourceFolder,
    setTransferRoomOpen,
    setTransferToOtherMode,
    setUploadTargetFolder,
  } = folderDialogs;

  const handleMoveAcrossSpaces = useCallback(
    (folder: FolderTarget) => {
      void toast.promise(
        moveNodesAcrossSpaces([folder.id], space, translateMessage).then(
          async (result) => {
            if (!result.success) {
              throw new Error(result.error || t`Failed to move folder`);
            }
            await refreshAfterMutation();
            onClearSelection?.();
            return result;
          },
        ),
        {
          loading: t`Moving folder...`,
          success: t`Folder moved`,
          error: (error: unknown) =>
            error instanceof Error ? error.message : t`Failed to move folder`,
        },
      );
    },
    [onClearSelection, refreshAfterMutation, space, t, translateMessage],
  );

  const handleDownload = useCallback(
    (folder: FolderTarget) => {
      const documentsCount = isTreeFolder(folder)
        ? folder.documentsCount
        : getTotalDocumentCount(folder);
      const foldersCount = isTreeFolder(folder)
        ? folder.hasChildren
          ? 1
          : 0
        : getTotalFolderCount(folder);

      if (documentsCount === 0 && foldersCount === 0) {
        toast.error(t`This folder has no downloadable items.`);
        return;
      }
      setDownloadTarget(folder);
    },
    [setDownloadTarget, t],
  );

  const handleAssignTags = useCallback(
    (folder: FolderTarget) => {
      void assignTagsFlow.openSingle({
        contentType: isDataroom ? "dataroomFolder" : "folder",
        id: folder.id,
        itemLabel: folder.name,
      });
    },
    [assignTagsFlow, isDataroom],
  );

  const handleFolderAction = useCallback(
    (action: string, folder: FolderTarget) => {
      if (readOnly && action !== "download") return;
      switch (action) {
        case "create-folder":
          if (isTreeFolder(folder)) {
            setFolderToCreateIn(folder);
          } else {
            setCreateInTableFolder(folder);
          }
          break;
        case "upload":
          docCap.guard(() => setUploadTargetFolder(folder));
          break;
        case "create-folder-in-section":
          setCreateIntoSectionId(folder.id);
          break;
        case "upload-in-section":
          docCap.guard(() => {
            setSectionInsertIntent({ intoSectionId: folder.id });
            activateUppy();
            openUploadModal();
          });
          break;
        case "restore":
          handleRestore(folder);
          break;
        case "delete-permanent":
          handlePermanentDelete(folder);
          break;
        case "add-section-above":
          void createSection({
            parentId: openFolderId ?? null,
            beforeNodeId: folder.id,
          });
          break;
        case "add-section-below":
          void createSection({
            parentId: openFolderId ?? null,
            afterNodeId: folder.id,
          });
          break;
        case "rename":
          setFolderToRename(folder);
          setRenameOpen(true);
          break;
        case "download":
          void handleDownload(folder);
          break;
        case "move":
          void handleMoveToFolder(folder);
          break;
        case "move-to-space":
          void handleMoveAcrossSpaces(folder);
          break;
        case "assign-tags":
          void handleAssignTags(folder);
          break;
        case "add-dataroom":
          roomsGate.guard(() => {
            setSelectedItems({
              documents: [],
              folders: [toSelected(folder)],
            });
            setAddToRoomMode("add");
            setAddRoomOpen(true);
          });
          break;
        case "move-dataroom":
          roomsGate.guard(() => {
            setSelectedItems({
              documents: [],
              folders: [toSelected(folder)],
            });
            setAddToRoomMode("move");
            setAddRoomOpen(true);
          });
          break;
        case "copy-to-other-dataroom":
        case "move-to-other-dataroom":
          roomsGate.guard(() => {
            setSelectedItems({
              documents: [],
              folders: [toSelected(folder)],
            });
            setTransferToOtherMode(
              action === "copy-to-other-dataroom" ? "copy" : "move",
            );
            setTransferRoomOpen(true);
          });
          break;
        case "create-dataroom":
          roomsGate.guard(() => {
            setSourceFolder(folder);
            setCreateRoomOpen(true);
          });
          break;
        case "create-link":
          onCreateLink?.(folder);
          break;
        case "trash":
          handleMoveToTrash(folder);
          break;
        default:
          break;
      }
    },
    [
      createSection,
      docCap,
      handleAssignTags,
      handleDownload,
      handleMoveToFolder,
      handleMoveAcrossSpaces,
      handleMoveToTrash,
      handlePermanentDelete,
      handleRestore,
      onCreateLink,
      openFolderId,
      openUploadModal,
      readOnly,
      activateUppy,
      roomsGate,
      setAddToRoomMode,
      setCreateInTableFolder,
      setCreateIntoSectionId,
      setSourceFolder,
      setFolderToCreateIn,
      setUploadTargetFolder,
      setFolderToRename,
      setAddRoomOpen,
      setCreateRoomOpen,
      setTransferRoomOpen,
      setRenameOpen,
      setSelectedItems,
      setTransferToOtherMode,
      toSelected,
    ],
  );

  return { handleFolderAction, handleAssignTags };
}
