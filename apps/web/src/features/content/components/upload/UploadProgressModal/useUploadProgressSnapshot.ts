"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";
import { useLingui } from "@lingui/react/macro";
import type Uppy from "@uppy/core";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";

import {
  createFileProgress,
  isUploadProcessing,
  type FileProgress,
  type FileType,
} from "./fileProgress";

type UploadSnapshotOptions = {
  uppy: Uppy<UploadMeta, UploadBody>;
  isOpen: boolean;
  cancelledFiles: FileProgress[];
  setFiles: (
    updater: FileProgress[] | ((prev: FileProgress[]) => FileProgress[]),
  ) => void;
  setCancelledFiles: (
    updater: FileProgress[] | ((prev: FileProgress[]) => FileProgress[]),
  ) => void;
  setOverallProgress: (updater: number | ((prev: number) => number)) => void;
  setUploadSpeed: (
    updater: number | null | ((prev: number | null) => number | null),
  ) => void;
  speedSamplesRef: RefObject<{ bytes: number; timestamp: number }[]>;
};

export function useUploadProgressSnapshot({
  uppy,
  isOpen,
  cancelledFiles,
  setFiles,
  setCancelledFiles,
  setOverallProgress,
  setUploadSpeed,
  speedSamplesRef,
}: UploadSnapshotOptions) {
  const { t } = useLingui();

  const fileKey = (file: FileProgress): string =>
    [
      file.id,
      file.name,
      file.size,
      file.progress,
      file.status,
      file.contentType ?? "",
      file.status === "error" ? file.error : "",
    ].join("\u0000");

  const sameFiles = (a: FileProgress[], b: FileProgress[]): boolean =>
    a.length === b.length &&
    a.every((file, index) => {
      const other = b[index];
      return other !== undefined && fileKey(file) === fileKey(other);
    });

  const updateFiles = useEffectEvent(() => {
    const uppyFiles = Object.values(uppy.getState().files) as FileType[];

    if (uppyFiles.length === 0) {
      setFiles((prev) => (prev.length === 0 ? prev : []));
      setCancelledFiles((prev) => (prev.length === 0 ? prev : []));
      setOverallProgress((prev) => (prev === 0 ? prev : 0));
      return;
    }

    const cancelledFileIds = new Set(cancelledFiles.map((f) => f.id));

    const isProcessing = isUploadProcessing(uppy);
    const fileProgressList: FileProgress[] = [];
    for (const file of uppyFiles) {
      if (cancelledFileIds.has(file.id)) continue;
      fileProgressList.push(
        createFileProgress(
          file,
          t`Unknown file`,
          isProcessing,
          t`Upload failed`,
        ),
      );
    }

    setFiles((prev) =>
      sameFiles(prev, fileProgressList) ? prev : fileProgressList,
    );

    if (fileProgressList.length > 0) {
      const totalProgress = fileProgressList.reduce(
        (sum, file) => sum + file.progress,
        0,
      );
      const rawOverall = Math.round(totalProgress / fileProgressList.length);
      const nextOverall = isProcessing && rawOverall >= 100 ? 99 : rawOverall;
      setOverallProgress((prev) => (prev === nextOverall ? prev : nextOverall));
    } else {
      setOverallProgress(0);
    }
  });

  const updateUploadSpeed = useEffectEvent(() => {
    if (!isOpen) return;

    const uppyFiles = Object.values(uppy.getState().files) as FileType[];
    const isUploading = uppyFiles.some(
      (file) =>
        file.progress.uploadStarted &&
        !file.progress.uploadComplete &&
        !file.isPaused,
    );

    if (!isUploading) {
      speedSamplesRef.current = [];
      setUploadSpeed(null);
      return;
    }

    const totalBytesUploaded = uppyFiles.reduce(
      (sum, file) =>
        sum +
        (typeof file.progress.bytesUploaded === "number"
          ? file.progress.bytesUploaded
          : 0),
      0,
    );
    const now = performance.now();
    const samples = speedSamplesRef.current;

    samples.push({ bytes: totalBytesUploaded, timestamp: now });

    const SPEED_WINDOW_MS = 5000;
    while (samples.length > 1) {
      const first = samples[0];
      if (!first || now - first.timestamp <= SPEED_WINDOW_MS) break;
      samples.shift();
    }
    if (samples.length > 100) samples.splice(0, samples.length - 100);

    const oldest = samples[0];
    if (!oldest) return;

    const elapsedMs = now - oldest.timestamp;
    const bytesDelta = totalBytesUploaded - oldest.bytes;

    if (samples.length < 2 || elapsedMs < 1000 || bytesDelta <= 0) return;

    setUploadSpeed((bytesDelta / elapsedMs) * 1000);
  });

  useEffect(() => {
    updateFiles();
    const handleUpdate = () => {
      updateFiles();
      updateUploadSpeed();
    };

    uppy.on("upload-progress", handleUpdate);
    uppy.on("upload", handleUpdate);
    uppy.on("upload-success", handleUpdate);
    uppy.on("upload-error", handleUpdate);
    uppy.on("complete", handleUpdate);
    uppy.on("state-update", handleUpdate);
    uppy.on("files-added", handleUpdate);
    uppy.on("file-removed", handleUpdate);

    return () => {
      uppy.off("upload-progress", handleUpdate);
      uppy.off("upload", handleUpdate);
      uppy.off("upload-success", handleUpdate);
      uppy.off("upload-error", handleUpdate);
      uppy.off("complete", handleUpdate);
      uppy.off("state-update", handleUpdate);
      uppy.off("files-added", handleUpdate);
      uppy.off("file-removed", handleUpdate);
    };
  }, [uppy]);
}
