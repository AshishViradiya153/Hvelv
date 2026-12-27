"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import type Uppy from "@uppy/core";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { getMimeHintFromLocalFile } from "@/lib/utils/file/fileHelpers";

import type { FileProgress } from "./fileProgress";

type UploadActionsOptions = {
  uppy: Uppy<UploadMeta, UploadBody>;
  setCancelledFiles: (
    updater: FileProgress[] | ((prev: FileProgress[]) => FileProgress[]),
  ) => void;
};

export function useUploadProgressActions({
  uppy,
  setCancelledFiles,
}: UploadActionsOptions) {
  const { t } = useLingui();

  const handleRetry = useCallback(
    (fileId: string) => {
      void uppy.retryUpload(fileId);
    },
    [uppy],
  );

  const handleResume = useCallback(
    (fileId?: string) => {
      if (fileId) {
        uppy.pauseResume(fileId);
      } else {
        void uppy.upload();
      }
    },
    [uppy],
  );

  const handleCancel = useCallback(
    (fileId: string) => {
      const file = uppy.getFiles().find((f) => f.id === fileId);
      if (file) {
        let progress = 0;
        if (
          typeof file.progress.bytesUploaded === "number" &&
          typeof file.progress.bytesTotal === "number" &&
          file.progress.bytesTotal > 0
        ) {
          progress = Math.round(
            (file.progress.bytesUploaded / file.progress.bytesTotal) * 100,
          );
        }

        uppy.removeFile(fileId);

        const cancelledFile: FileProgress = {
          id: fileId,
          name: file.name || t`Unknown file`,
          size: file.size || 0,
          progress,
          contentType: getMimeHintFromLocalFile({
            name: file.name || "",
            type: file.type,
          }),
          status: "cancelled",
        };

        setCancelledFiles((prev) => [...prev, cancelledFile]);
      }
    },
    [uppy, t, setCancelledFiles],
  );

  return { handleRetry, handleResume, handleCancel };
}
