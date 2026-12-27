"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";
import { useLingui } from "@lingui/react/macro";
import Uppy from "@uppy/core";
import { toast } from "sonner";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { isSystemFile } from "@/lib/utils/file/filterSystemFiles";
import { isNestedPath } from "@/lib/utils/upload/paths";
import { warnRestriction } from "@/lib/utils/upload/uppyLimits";
import { voidCallback } from "@/lib/utils/voidCallback";

import {
  extractFileMetadata,
  type FileType,
  type UploadResultType,
} from "./uploadMetadata";

type UploadModalEventsOptions = {
  uppy: Uppy<UploadMeta, UploadBody> | null;
  onClose: () => void;
  // Only hosts whose Uppy outlives the modal may close on upload-start.
  closeOnUploadStart?: boolean | undefined;
  dataRoomId?: string | null | undefined;
  alsoInLibraryRef: RefObject<boolean>;
  batchLibraryVisibleRef: RefObject<boolean | undefined>;
  activePageCountMapRef: RefObject<Map<string, number | null>>;
  activeSheetNamesMapRef: RefObject<Map<string, string[]>>;
  allowNested: (nested: boolean) => boolean;
  onFilesAdded: (files: FileType[]) => void | Promise<void>;
  onComplete: (result: UploadResultType) => void | Promise<void>;
  cancelScheduledTimeout: (
    timerId: ReturnType<typeof setTimeout> | null,
  ) => void;
  clearAllScheduledTimeouts: () => void;
  modalCloseCleanupTimerRef: RefObject<ReturnType<typeof setTimeout> | null>;
  uploadJustStartedRef: RefObject<boolean>;
};

type UploadModalEventHandlers = {
  onFilesAdded: (files: FileType[]) => void | Promise<void>;
  onUploadStart: (uploadID: string, files: FileType[]) => void | Promise<void>;
  onError: (error: Error) => void;
  onRestrictionFailed: (file: FileType | undefined, error: Error) => void;
  onComplete: (result: UploadResultType) => void | Promise<void>;
};

function bindUploadModalEvents(
  uppy: Uppy<UploadMeta, UploadBody>,
  handlers: UploadModalEventHandlers,
): () => void {
  const onFilesAdded = voidCallback(handlers.onFilesAdded);
  const onUploadStart = voidCallback(handlers.onUploadStart);
  const onComplete = voidCallback(handlers.onComplete);

  uppy.on("files-added", onFilesAdded);
  uppy.on("upload", onUploadStart);
  uppy.on("error", handlers.onError);
  uppy.on("restriction-failed", handlers.onRestrictionFailed);
  uppy.on("complete", onComplete);

  return () => {
    uppy.off("files-added", onFilesAdded);
    uppy.off("upload", onUploadStart);
    uppy.off("error", handlers.onError);
    uppy.off("restriction-failed", handlers.onRestrictionFailed);
    uppy.off("complete", onComplete);
  };
}

export function useUploadModalEvents({
  uppy,
  onClose,
  closeOnUploadStart = false,
  dataRoomId,
  alsoInLibraryRef,
  batchLibraryVisibleRef,
  activePageCountMapRef,
  activeSheetNamesMapRef,
  allowNested,
  onFilesAdded,
  onComplete,
  cancelScheduledTimeout,
  clearAllScheduledTimeouts,
  modalCloseCleanupTimerRef,
  uploadJustStartedRef,
}: UploadModalEventsOptions) {
  const { t } = useLingui();

  const onFilesAddedEvent = useEffectEvent(onFilesAdded);
  const onCompleteEvent = useEffectEvent(onComplete);

  const handleUploadStart = async (_uploadID: string, files: FileType[]) => {
    if (!uppy) return;

    uploadJustStartedRef.current = true;
    if (closeOnUploadStart) onClose();

    cancelScheduledTimeout(modalCloseCleanupTimerRef.current);

    batchLibraryVisibleRef.current = dataRoomId
      ? alsoInLibraryRef.current
      : undefined;

    // Covers a click that lands before `files-added` finished.
    const uppyFiles = Object.values(uppy.getState().files);
    const missingMetadata = uppyFiles.filter(
      (f) => !activePageCountMapRef.current.has(f.id),
    );

    if (missingMetadata.length > 0) {
      const metadataResults = await Promise.allSettled(
        missingMetadata.map(async (uppyFile) => {
          const metadata = await extractFileMetadata(uppyFile, {
            uppy,
            pageCountMap: activePageCountMapRef.current,
          });
          return { fileId: uppyFile.id, ...metadata };
        }),
      );

      metadataResults.forEach((result) => {
        if (result.status === "fulfilled") {
          const { fileId, sheetNames } = result.value;
          if (sheetNames !== null && sheetNames.length > 0) {
            activeSheetNamesMapRef.current.set(fileId, sheetNames);
          }
        }
      });
    }

    const createsNestedFolders = files.some((file) =>
      isNestedPath(
        (file.meta as { relativePath?: string | null | undefined })
          .relativePath,
      ),
    );

    if (!allowNested(createsNestedFolders)) {
      if (createsNestedFolders) {
        for (const file of files) {
          if (!isNestedPath(file.meta.relativePath ?? null)) continue;
          uppy.removeFile(file.id);
          activePageCountMapRef.current.delete(file.id);
          activeSheetNamesMapRef.current.delete(file.id);
        }
        toast.error(t`Folder upload is not available`, {
          description: t`Only the files at the top level were kept.`,
        });
      }
      return;
    }
  };
  const onUploadStart = useEffectEvent(handleUploadStart);

  const onError = useEffectEvent((error: Error) => {
    console.error("Upload error:", error);
  });

  const onRestrictionFailed = useEffectEvent(
    (file: FileType | undefined, error: Error) => {
      if (!uppy || !file) return;

      if (isSystemFile(file.name || file.id)) {
        uppy.removeFile(file.id);
        return;
      }

      const reason = error.message || t`File not supported`;
      warnRestriction(file.name, reason, "upload-modal");
      toast.error(t`Unsupported file`, {
        description: file.name,
      });
      uppy.removeFile(file.id);
    },
  );

  useEffect(() => {
    if (!uppy) return;

    return bindUploadModalEvents(uppy, {
      onFilesAdded: onFilesAddedEvent,
      onUploadStart,
      onError,
      onRestrictionFailed,
      onComplete: onCompleteEvent,
    });
  }, [uppy]);

  useEffect(() => {
    return () => {
      clearAllScheduledTimeouts();
    };
  }, [clearAllScheduledTimeouts, uppy]);
}
