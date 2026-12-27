"use client";

import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { FolderStructureFooter } from "@/features/folders/components/FolderStructureFooter";
import { FolderStructureReview } from "@/features/folders/components/FolderStructureReview";
import type { ContentFilter } from "@/lib/constants";

import { FolderUploadZone } from "./FolderUploadZone";
import { useImportFolderTab } from "./useImportFolderTab";

type Props = {
  organizationSlug: string;
  parentFolderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  dataRoomId?: string | undefined;
  intoSectionId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  onClose: () => void;
  onSuccess?: (() => void | Promise<void>) | undefined;
};

export function ImportFolderTab({
  organizationSlug,
  parentFolderId = null,
  activeFilter = "organization",
  dataRoomId,
  intoSectionId,
  space = "library",
  onClose,
  onSuccess,
}: Props) {
  const { t } = useLingui();
  const {
    phase,
    dragging,
    setDragging,
    parsing,
    fileName,
    structure,
    onStructureChange,
    errors,
    warnings,
    submitError,
    pending,
    folderCount,
    sectionCount,
    maxDepth,
    reviewErrors,
    createLabel,
    maxFolders,
    inputRef,
    onFile,
    onDownloadTemplate,
    reset,
    onCreate,
  } = useImportFolderTab({
    organizationSlug,
    parentFolderId,
    activeFilter,
    dataRoomId,
    intoSectionId,
    space,
    onClose,
    onSuccess,
  });

  const isCreating = phase === "creating";
  const isBusy = pending || parsing || isCreating;

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden",
        (phase === "review" || isCreating) && "min-h-[min(55dvh,28rem)]",
      )}
    >
      {phase === "upload" ? (
        <FolderUploadZone
          inputRef={inputRef}
          parsing={parsing}
          dragging={dragging}
          fileName={fileName}
          errors={errors}
          maxFolders={maxFolders}
          onDraggingChange={setDragging}
          onFile={onFile}
          onDownloadTemplate={onDownloadTemplate}
        />
      ) : null}

      {(phase === "review" || isCreating) && structure ? (
        <FolderStructureReview
          fileName={fileName}
          folderCount={folderCount}
          sectionCount={sectionCount}
          maxDepth={maxDepth}
          warnings={warnings}
          reviewErrors={reviewErrors}
          submitError={submitError}
          disabled={isCreating}
          structure={structure}
          onStructureChange={onStructureChange}
        />
      ) : null}

      <FolderStructureFooter
        isBusy={isBusy}
        folderCount={folderCount}
        sectionCount={sectionCount}
        reviewErrorsCount={reviewErrors.length}
        createLabel={createLabel}
        resetLabel={phase === "upload" ? undefined : t`Choose another file`}
        showCreate={phase !== "upload"}
        onCancel={onClose}
        onReset={reset}
        onCreate={onCreate}
      />
    </div>
  );
}
