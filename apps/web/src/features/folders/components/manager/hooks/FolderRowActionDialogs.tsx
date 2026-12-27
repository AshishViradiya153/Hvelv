"use client";

import type { ReactNode, RefObject } from "react";
import dynamic from "next/dynamic";

import { ContentDialogs, type useContentDialogs } from "@/features/content";
import {
  AddToRoomDialog,
  CreateRoomFromFolder,
  TransferToRoomDialog,
  type RoomTreeRef,
} from "@/features/datarooms";
import { CreateFolderDialog } from "@/features/folders/components/CreateFolderDialog";
import { RenameFolderDialog } from "@/features/folders/components/RenameFolderDialog";
import type { useWorkbenchTabs } from "@/features/organization";
import { AssignTagsDialogHost, type useAssignTagsFlow } from "@/features/tags";
import { DownloadOptionsDialog } from "@/features/viewer";
import type { ContentFilter } from "@/lib/constants";

import type { useFolderDialogs } from "./useFolderDialogs";
import type { useFolderDownload } from "./useFolderDownload";
import type { CompleteFolderMutation } from "./useFolderMutationDialogs";

// Upload pulls in Uppy/Tus; load only when a row "Upload here" is actually used.
const UploadModal = dynamic(
  () =>
    import("@/features/content").then((mod) => ({
      default: mod.UploadModal,
    })),
  { ssr: false },
);

interface FolderRowActionDialogsProps {
  activeFilter: ContentFilter;
  assignTagsFlow: ReturnType<typeof useAssignTagsFlow>;
  completeFolderMutation: CompleteFolderMutation;
  contentDialogs: ReturnType<typeof useContentDialogs>;
  dataroomId?: string | undefined;
  docCapLimit: ReactNode;
  download: ReturnType<typeof useFolderDownload>;
  folderDialogs: ReturnType<typeof useFolderDialogs>;
  isDataroom: boolean;
  onClearSelection?: (() => void) | undefined;
  openFolderId: string | null;
  organizationId: string;
  organizationSlug: string;
  roomsGateLimit: ReactNode;
  sharedAssignTagsFlow?: ReturnType<typeof useAssignTagsFlow> | undefined;
  space: "library" | "personal";
  trashGateLimit: ReactNode;
  treeRef: RefObject<RoomTreeRef | null> | undefined;
  workbenchTabs: ReturnType<typeof useWorkbenchTabs>;
}

/** Every dialog the folder row actions can open, composed fresh each commit. */
export function FolderRowActionDialogs({
  activeFilter,
  assignTagsFlow,
  completeFolderMutation,
  contentDialogs,
  dataroomId,
  docCapLimit,
  download,
  folderDialogs,
  isDataroom,
  onClearSelection,
  openFolderId,
  organizationId,
  organizationSlug,
  roomsGateLimit,
  sharedAssignTagsFlow,
  space,
  trashGateLimit,
  treeRef,
  workbenchTabs,
}: FolderRowActionDialogsProps) {
  const {
    createIntoSectionId,
    setCreateIntoSectionId,
    createInTableFolder,
    setCreateInTableFolder,
    uploadTargetFolder,
    setUploadTargetFolder,
    isRenameOpen,
    setRenameOpen,
    folderToRename,
    setFolderToRename,
    isAddRoomOpen,
    setAddRoomOpen,
    addToRoomMode,
    isTransferRoomOpen,
    setTransferRoomOpen,
    transferToOtherMode,
    createRoomOpen,
    setCreateRoomOpen,
    sourceFolder,
    setSourceFolder,
    selectedItems,
    setSelectedItems,
  } = folderDialogs;
  const {
    downloadTarget,
    setDownloadTarget,
    downloadStarting,
    startFolderDownload,
    downloadDialogTitle,
  } = download;

  return (
    <>
      <CreateFolderDialog
        isOpen={createIntoSectionId !== null}
        onClose={() => setCreateIntoSectionId(null)}
        organizationSlug={organizationSlug}
        parentFolderId={openFolderId}
        activeFilter={activeFilter}
        dataRoomId={dataroomId}
        space={space}
        intoSectionId={createIntoSectionId}
      />
      <CreateFolderDialog
        isOpen={createInTableFolder !== null}
        onClose={() => setCreateInTableFolder(null)}
        organizationSlug={organizationSlug}
        parentFolderId={createInTableFolder?.id ?? null}
        activeFilter={activeFilter}
        dataRoomId={dataroomId}
        space={space}
      />
      {uploadTargetFolder ? (
        <UploadModal
          isOpen
          onClose={() => setUploadTargetFolder(null)}
          folderId={uploadTargetFolder.id}
          dataRoomId={dataroomId}
          space={space}
          treeRef={treeRef}
        />
      ) : null}
      <DownloadOptionsDialog
        isOpen={downloadTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDownloadTarget(null);
        }}
        title={downloadDialogTitle}
        starting={downloadStarting}
        onStart={(opts) => void startFolderDownload(opts)}
      />
      <RenameFolderDialog
        isOpen={isRenameOpen}
        onClose={() => {
          setRenameOpen(false);
          setFolderToRename(null);
        }}
        folderId={folderToRename?.id ?? null}
        folderName={folderToRename?.name ?? ""}
        dataRoomId={dataroomId}
        space={space}
        onSuccess={(newName) => {
          if (folderToRename) {
            workbenchTabs.renameFolder(folderToRename.id, newName);
          }
          void completeFolderMutation();
          setRenameOpen(false);
          setFolderToRename(null);
        }}
      />
      {sharedAssignTagsFlow ? null : (
        <AssignTagsDialogHost
          session={assignTagsFlow.session}
          tagOptions={assignTagsFlow.tagOptions}
          handleCreateTag={assignTagsFlow.handleCreateTag}
          isAssignTagsPending={assignTagsFlow.isAssignTagsPending}
          onClose={assignTagsFlow.close}
          saveTagIdsMany={assignTagsFlow.saveTagIdsMany}
          onAfterSave={() => completeFolderMutation()}
          onClearSelection={onClearSelection}
          LimitDialog={assignTagsFlow.LimitDialog}
        />
      )}
      {!contentDialogs.isShared ? (
        <ContentDialogs
          controller={contentDialogs}
          organizationSlug={organizationSlug}
        />
      ) : null}
      {trashGateLimit}
      {roomsGateLimit}
      {docCapLimit}
      {isDataroom && dataroomId && isTransferRoomOpen ? (
        <TransferToRoomDialog
          onClose={() => {
            setTransferRoomOpen(false);
            setSelectedItems({ documents: [], folders: [] });
            onClearSelection?.();
          }}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          sourceDataRoomId={dataroomId}
          mode={transferToOtherMode}
          items={{
            folders: selectedItems.folders,
            documents: selectedItems.documents,
          }}
          onSuccess={() => {
            void completeFolderMutation({
              clearTableSelection: true,
              includeDocuments: true,
            });
          }}
        />
      ) : null}
      {!isDataroom ? (
        <>
          <AddToRoomDialog
            isOpen={isAddRoomOpen}
            onClose={() => {
              setAddRoomOpen(false);
              setSelectedItems({ documents: [], folders: [] });
            }}
            organizationId={organizationId}
            organizationSlug={organizationSlug}
            items={selectedItems}
            mode={addToRoomMode}
            onSuccess={() => {
              void completeFolderMutation({ clearTableSelection: true });
            }}
          />
          {sourceFolder ? (
            <CreateRoomFromFolder
              isOpen={createRoomOpen}
              onClose={() => {
                setCreateRoomOpen(false);
                setSourceFolder(null);
                onClearSelection?.();
              }}
              folderId={sourceFolder.id}
              folderName={sourceFolder.name}
              organizationId={organizationId}
              space={space}
              organizationSlug={organizationSlug}
              onSuccess={() => {
                void completeFolderMutation({ clearTableSelection: true });
              }}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
