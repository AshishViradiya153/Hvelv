"use client";

import { useContext, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { DropOverlay } from "@/components/common/DropOverlay";
import { ActivateUppyContext } from "@/components/providers/ActivateUppyContext";
import { useActiveOrganization } from "@/features/organization";
import { useUppy } from "@/hooks/upload/uppyContext";
import type { ContentCtx } from "@/lib/constants/content";

import { useFolderTree } from "../../tree/Context";
import { useDragDropHandlers } from "./useDragDropHandlers";
import { useDropUpload } from "./useDropUpload";

const UploadModal = dynamic(
  () =>
    import("@/features/content").then((m) => ({
      default: m.UploadModal,
    })),
  {
    ssr: false,
  },
);

interface GlobalDropTargetProps {
  children: React.ReactNode;
  folderId?: string | null | undefined;
  context?: ContentCtx | undefined;
  space?: "library" | "personal" | undefined;
  fileManagerSelectionType?: "files" | "folders" | "both" | undefined;
  disabled?: boolean | undefined;
}

export function GlobalDropTarget({
  children,
  folderId = null,
  context,
  space = "library",
  fileManagerSelectionType = "both",
  disabled = false,
}: GlobalDropTargetProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const activate = useContext(ActivateUppyContext);
  const {
    uppy,
    isUploadOpen,
    closeUploadModal,
    openUploadProgress,
    planExtensions: contextExts,
  } = useUppy();
  const treeContext = useFolderTree();
  const { activeOrganization } = useActiveOrganization();
  const organizationSlug = activeOrganization?.slug ?? "";
  const isDataroom = context?.type === "dataroom";
  const dataRoomId = isDataroom ? context.dataroomId : undefined;

  const drop = useDropUpload({
    organizationSlug,
    dataRoomId,
    uppy,
    activeOrganization,
    openUploadProgress,
    contextExts,
    tr,
  });

  const resolvedSelectionType = drop.fmMode(fileManagerSelectionType);

  const drag = useDragDropHandlers({
    activate,
    processFiles: drop.processFiles,
    pendingFilesRef: drop.pendingFilesRef,
    skippedBundlesRef: drop.skippedBundlesRef,
    gateReady: drop.gateReady,
    allowNested: drop.allowNested,
    docReady: drop.docReady,
    docGuard: drop.docGuard,
    uppy,
    activeOrganization,
  });

  useEffect(() => {
    activate();
  }, [activate]);

  const dropHint = useMemo(() => {
    if (resolvedSelectionType === "files") {
      return t`Drag and drop file here`;
    }
    if (resolvedSelectionType === "folders") {
      return t`Drag and drop folder here`;
    }
    return t`Drop your files or folders here`;
  }, [resolvedSelectionType, t]);

  return (
    <>
      <div
        className="relative h-full min-h-full w-full"
        onDragEnter={disabled ? undefined : drag.handleDragEnter}
        onDragLeave={disabled ? undefined : drag.handleDragLeave}
        onDragOver={disabled ? undefined : drag.handleDragOver}
        onDrop={disabled ? undefined : drag.handleDrop}
      >
        {children}
        {!disabled && drag.isDragOver && (
          <DropOverlay title={dropHint} description={drop.uploadNote} />
        )}
      </div>
      <UploadModal
        isOpen={isUploadOpen}
        onClose={closeUploadModal}
        closeOnUploadStart
        uppyInstance={uppy ?? undefined}
        folderId={folderId}
        dataRoomId={dataRoomId}
        space={space}
        treeRef={treeContext?.treeRef}
        fileManagerSelectionType={resolvedSelectionType}
        folderGate={{
          ready: drop.gateReady,
          fmMode: drop.fmMode,
          allowNested: drop.allowNested,
          LimitDialog: drop.FolderLimitDialog,
        }}
      />
      {drop.FolderLimitDialog}
      {drop.DocLimitDialog}
    </>
  );
}
