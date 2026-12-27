"use client";

import { useMemo } from "react";

import type { FileProgress, FilterType } from "./fileProgress";

type UploadProgressStatsOptions = {
  files: FileProgress[];
  cancelledFiles: FileProgress[];
  filter: FilterType;
  preventDismissUntilComplete?: boolean | undefined;
};

export function useUploadProgressStats({
  files,
  cancelledFiles,
  filter,
  preventDismissUntilComplete,
}: UploadProgressStatsOptions) {
  const fileStats = useMemo(() => {
    let completedFiles = 0;
    let processingFiles = 0;
    let uploadingFiles = 0;
    let pausedFiles = 0;
    let errorFiles = 0;
    let settled = true;
    let totalSize = 0;
    let uploadedSize = 0;
    for (const f of files) {
      switch (f.status) {
        case "complete":
          completedFiles++;
          break;
        case "processing":
          processingFiles++;
          settled = false;
          break;
        case "uploading":
          uploadingFiles++;
          settled = false;
          break;
        case "paused":
          pausedFiles++;
          settled = false;
          break;
        case "error":
          errorFiles++;
          break;
        case "cancelled":
          break;
        case "pending":
          settled = false;
          break;
        default: {
          const exhaustive: never = (f as { status: never }).status;
          void exhaustive;
          settled = false;
          break;
        }
      }
      totalSize += f.size;
      uploadedSize += (f.size * f.progress) / 100;
    }

    return {
      totalFiles: files.length + cancelledFiles.length,
      completedFiles,
      processingFiles,
      uploadingFiles,
      pausedFiles,
      errorFiles,
      cancelledFilesCount: cancelledFiles.length,
      allSettled: files.length === 0 || settled,
      totalSize,
      uploadedSize,
    };
  }, [files, cancelledFiles]);

  const allFilesSettled = fileStats.allSettled;

  const canDismissPanel = !preventDismissUntilComplete || allFilesSettled;

  const filteredFiles = useMemo(() => {
    if (filter === "cancelled") {
      return cancelledFiles;
    }

    const activeFiles = files.filter((file) => {
      if (filter === "all") return true;
      if (filter === "uploaded") return file.status === "complete";
      if (filter === "uploading")
        return (
          file.status === "uploading" ||
          file.status === "paused" ||
          file.status === "processing"
        );
      // Remaining filters here are "failed" (cancelled handled above).
      return file.status === "error";
    });

    if (filter === "all" && cancelledFiles.length > 0) {
      return [...activeFiles, ...cancelledFiles];
    }

    return activeFiles;
  }, [files, cancelledFiles, filter]);

  const sizeStats = useMemo(
    () => ({
      totalSize: fileStats.totalSize,
      uploadedSize: fileStats.uploadedSize,
    }),
    [fileStats],
  );

  return {
    fileStats,
    allFilesSettled,
    canDismissPanel,
    filteredFiles,
    sizeStats,
  };
}
