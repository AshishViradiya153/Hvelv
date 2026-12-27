"use client";

import { useLingui } from "@lingui/react/macro";
import type { Uppy } from "@uppy/core";

import { AlertTriangle } from "@hvelv/ui/components/icons";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";

import { UploadProgressFileRow } from "./UploadProgressFileRow";
import { UploadProgressFilters } from "./UploadProgressFilters";
import { UploadProgressHeader } from "./UploadProgressHeader";
import { UploadProgressMinimized } from "./UploadProgressMinimized";
import { UploadProgressOverallBar } from "./UploadProgressOverallBar";
import { useUploadProgressActions } from "./useUploadProgressActions";
import { useUploadProgressAutoClose } from "./useUploadProgressAutoClose";
import { useUploadProgressSnapshot } from "./useUploadProgressSnapshot";
import { useUploadProgressState } from "./useUploadProgressState";
import { useUploadProgressStats } from "./useUploadProgressStats";

interface UploadProgressModalProps {
  uppy: Uppy<UploadMeta, UploadBody>;
  isOpen: boolean;
  onClose: () => void;
  preventDismissUntilComplete?: boolean | undefined;
  tabCloseReminder?: string | undefined;
}

export function UploadProgressModal({
  uppy,
  isOpen,
  onClose,
  preventDismissUntilComplete = false,
  tabCloseReminder,
}: UploadProgressModalProps) {
  const { t } = useLingui();
  const {
    isMinimized,
    setIsMinimized,
    files,
    setFiles,
    cancelledFiles,
    setCancelledFiles,
    overallProgress,
    setOverallProgress,
    filter,
    setFilter,
    uploadSpeed,
    setUploadSpeed,
    speedSamplesRef,
  } = useUploadProgressState();

  useUploadProgressSnapshot({
    uppy,
    isOpen,
    cancelledFiles,
    setFiles,
    setCancelledFiles,
    setOverallProgress,
    setUploadSpeed,
    speedSamplesRef,
  });

  useUploadProgressAutoClose({
    uppy,
    isOpen,
    files,
    onClose,
  });

  const { fileStats, canDismissPanel, filteredFiles, sizeStats } =
    useUploadProgressStats({
      files,
      cancelledFiles,
      filter,
      preventDismissUntilComplete,
    });

  const { handleRetry, handleResume, handleCancel } = useUploadProgressActions({
    uppy,
    setCancelledFiles,
  });

  if (!isOpen || fileStats.totalFiles === 0) return null;

  const completedFiles = fileStats.completedFiles;
  const processingFiles = fileStats.processingFiles;
  const totalFiles = fileStats.totalFiles;
  const uploadingCount =
    fileStats.uploadingFiles +
    fileStats.pausedFiles +
    fileStats.processingFiles;
  const errorFilesCount = fileStats.errorFiles;
  const cancelledFilesCount = fileStats.cancelledFilesCount;
  const isProcessing = processingFiles > 0;
  const uploadProgressLabel = isProcessing
    ? t`Processing ${processingFiles} of ${totalFiles}…`
    : t`${completedFiles} of ${totalFiles} complete`;
  const uploadedCountLabel = t`${completedFiles} Uploaded`;
  const uploadingCountLabel = t`${uploadingCount} Uploading`;
  const failedCountLabel = t`${errorFilesCount} Failed`;
  const cancelledCountLabel = t`${cancelledFilesCount} Cancelled`;
  const minimizedFilesLabel = t`${completedFiles}/${totalFiles} files`;
  const minimizedProgressLabel = isProcessing
    ? t`Processing…`
    : t`${overallProgress}% complete`;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50">
      <div className="bg-sidebar border-border pointer-events-auto w-[360px] rounded-lg border shadow-lg">
        <UploadProgressHeader
          isMinimized={isMinimized}
          onToggleMinimized={() => setIsMinimized(!isMinimized)}
          canDismissPanel={canDismissPanel}
          onClose={onClose}
          uploadSpeed={uploadSpeed}
          uploadingCount={fileStats.uploadingFiles}
          uploadProgressLabel={uploadProgressLabel}
        />

        {tabCloseReminder && !canDismissPanel ? (
          <div
            className="border-warning/25 bg-warning/10 text-foreground flex gap-2 border-b px-3 py-2"
            role="status"
          >
            <AlertTriangle
              className="text-warning mt-0.5 size-3.5 shrink-0"
              aria-hidden
            />
            <p className="text-xs leading-snug">{tabCloseReminder}</p>
          </div>
        ) : null}

        {!isMinimized && (
          <div className="bg-muted/20 flex flex-col gap-3 p-3">
            <UploadProgressFilters
              filter={filter}
              setFilter={setFilter}
              fileStats={fileStats}
              uploadedCountLabel={uploadedCountLabel}
              uploadingCountLabel={uploadingCountLabel}
              failedCountLabel={failedCountLabel}
              cancelledCountLabel={cancelledCountLabel}
            />

            <UploadProgressOverallBar
              overallProgress={overallProgress}
              uploadedSize={sizeStats.uploadedSize}
              totalSize={sizeStats.totalSize}
              isProcessing={isProcessing}
            />

            <div className="flex max-h-[240px] flex-col gap-1.5 overflow-y-auto">
              {filteredFiles.length === 0 ? (
                <p className="text-muted-foreground py-2 text-center text-xs">
                  {t`No files in this category`}
                </p>
              ) : (
                filteredFiles.map((file) => (
                  <UploadProgressFileRow
                    key={file.id}
                    file={file}
                    onRetry={handleRetry}
                    onResume={handleResume}
                    onCancel={handleCancel}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {isMinimized && (
          <UploadProgressMinimized
            overallProgress={overallProgress}
            uploadedSize={sizeStats.uploadedSize}
            totalSize={sizeStats.totalSize}
            minimizedFilesLabel={minimizedFilesLabel}
            minimizedProgressLabel={minimizedProgressLabel}
          />
        )}
      </div>
    </div>
  );
}
