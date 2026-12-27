"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";
import { toast } from "sonner";

import {
  asDataroomId,
  asDocumentId,
  asOrganizationId,
} from "@hvelv/shared/lib/ids";

import { tagIdsParser } from "@/features/content/shared/tables/params/tableNuqs.ts";
import { useRoom } from "@/features/datarooms";
import { resolveLibraryVisible } from "@/features/documents";
import { useActiveOrganization } from "@/features/organization";
import { bindUppyOrg } from "@/hooks/upload/uppyFactory";
import { useUppyInstance } from "@/hooks/upload/useUppyInstance";
import {
  cancelUnzipUpload,
  createUnzipUploadJob,
  discardUnzipUpload,
  getUnzipUploadStatus,
  retryUnzipUpload,
  type UnzipUploadStatus,
} from "@/lib/actions/unzip";
import {
  invalidateOrgContent,
  invalidateRoomCaches,
} from "@/lib/query/invalidation";
import {
  ARCHIVE_EXTENSIONS,
  ARCHIVE_EXTS,
  isSupportedArchiveName,
} from "@/lib/unzip/archiveTypes";
import { stageFromJob, type AutoUnzipStage } from "@/lib/unzip/stages";
import { UNZIP_MAX_UPLOAD_BYTES } from "@/lib/unzip/uploadLimit";
import { decodeTusKey } from "@/lib/utils/upload/paths";
import { toUppyAllowedFileTypes } from "@/lib/utils/upload/uppyLimits";
import { voidCallback } from "@/lib/utils/voidCallback";

const UNZIP_POLL_INTERVAL_MS = 2000;
/** Consecutive poll failures tolerated before surfacing a terminal failure. */
const UNZIP_POLL_FAILURE_LIMIT = 5;

export type AutoUnzipOptions = {
  organizationSlug: string;
  folderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
};

export function useAutoUnzip(options: AutoUnzipOptions) {
  const { t } = useLingui();
  const { organizationSlug, folderId, dataRoomId } = options;

  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id ?? "";
  const { dataroom } = useRoom({
    organizationSlug,
    dataroomId: dataRoomId ?? "",
    enabled: Boolean(dataRoomId && organizationSlug),
  });
  const roomOnlyUploads = dataroom?.roomOnlyUploads;

  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState<AutoUnzipStage>("idle");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [uploadPaused, setUploadPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<UnzipUploadStatus["state"]>(null);
  const [alsoInLibrary, setAlsoInLibrary] = useState(true);
  const [tagIdsParam] = useQueryState("tagId", tagIdsParser);

  const contextRef = useRef({
    fileName: null as string | null,
    fileSize: null as number | null,
    alsoInLibrary,
    folderId,
    dataRoomId,
    organizationId,
    tagIds: [] as string[],
  });

  useEffect(() => {
    contextRef.current = {
      fileName,
      fileSize,
      alsoInLibrary,
      folderId,
      dataRoomId,
      organizationId,
      tagIds: tagIdsParam ?? [],
    };
  });

  const uploadRef = useRef<{
    key: string | null;
    documentId: string | null;
    versionId: string | null;
  }>({ key: null, documentId: null, versionId: null });
  const createJobInFlightRef = useRef(false);
  // Once the user cancels, rollback may delete the ZIP document; polls must
  // not reinterpret the resulting missing job as a failure.
  const cancelRequestedRef = useRef(false);
  const isCancelRequested = useCallback(() => cancelRequestedRef.current, []);

  const [pollTick, setPollTick] = useState(0);
  const pollInFlightRef = useRef(false);
  const pollFailureStreakRef = useRef(0);

  const invalidateContent = useCallback(() => {
    return Promise.all([
      invalidateOrgContent(organizationSlug),
      ...(dataRoomId
        ? [invalidateRoomCaches(organizationSlug, dataRoomId)]
        : []),
    ]);
  }, [organizationSlug, dataRoomId]);

  const autoAlsoInLibraryKey = `${isOpen}|${dataRoomId ?? ""}|${String(
    roomOnlyUploads,
  )}`;
  const [prevAutoAlsoInLibraryKey, setPrevAutoAlsoInLibraryKey] =
    useState(autoAlsoInLibraryKey);
  if (autoAlsoInLibraryKey !== prevAutoAlsoInLibraryKey) {
    setPrevAutoAlsoInLibraryKey(autoAlsoInLibraryKey);
    if (isOpen) {
      setAlsoInLibrary(
        dataRoomId ? resolveLibraryVisible(undefined, roomOnlyUploads) : true,
      );
    }
  }

  const uppy = useUppyInstance({
    restrictions: {
      maxNumberOfFiles: 1,
      maxFileSize: UNZIP_MAX_UPLOAD_BYTES,
      allowedFileTypes: toUppyAllowedFileTypes(ARCHIVE_EXTS),
    },
    autoProceed: false,
    allowMultipleUploads: false,
    allowMultipleUploadBatches: false,
  });

  useEffect(() => {
    bindUppyOrg(uppy, activeOrganization);
  }, [uppy, activeOrganization]);

  useEffect(() => {
    if (!isOpen) return;
    pollFailureStreakRef.current = 0;

    let cancelled = false;
    const wasCancelled = (): boolean => cancelled;

    const intervalId = setInterval(() => {
      void pollOnce();
    }, UNZIP_POLL_INTERVAL_MS);

    const pollOnce = async () => {
      const documentId = uploadRef.current.documentId;
      if (wasCancelled() || pollInFlightRef.current) return;
      if (cancelRequestedRef.current) {
        setStage("cancelled");
        clearInterval(intervalId);
        return;
      }
      if (!documentId) {
        clearInterval(intervalId);
        return;
      }
      pollInFlightRef.current = true;
      try {
        const result = await getUnzipUploadStatus({
          organizationId: asOrganizationId(contextRef.current.organizationId),
          documentId: asDocumentId(documentId),
        });
        if (wasCancelled()) return;
        // User cancelled while this poll was in flight: do not resurrect
        // the extracting stage over the cancelled state.
        if (isCancelRequested()) {
          setStage("cancelled");
          clearInterval(intervalId);
          return;
        }
        if (!result.success) {
          // A transient poll failure must not flip a running job to
          // "failed"; only a sustained streak is terminal.
          if (++pollFailureStreakRef.current >= UNZIP_POLL_FAILURE_LIMIT) {
            setError(result.error);
            setStage("failed");
            clearInterval(intervalId);
          }
          return;
        }
        pollFailureStreakRef.current = 0;
        setJob(result.data.state);
        const nextStage = stageFromJob(result.data.state);
        setStage(nextStage);
        if (
          nextStage === "completed" ||
          nextStage === "partial" ||
          nextStage === "failed" ||
          nextStage === "cancelled"
        ) {
          clearInterval(intervalId);
          return;
        }
      } catch (pollError) {
        if (!wasCancelled()) {
          console.warn("[auto-unzip] poll failed", pollError);
          if (++pollFailureStreakRef.current >= UNZIP_POLL_FAILURE_LIMIT) {
            setStage("failed");
            clearInterval(intervalId);
          }
        }
      } finally {
        pollInFlightRef.current = false;
      }
    };

    void pollOnce();

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [isOpen, pollTick, isCancelRequested]);

  const openModal = useCallback(() => {
    setError(null);
    setIsOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  const reset = useCallback(() => {
    uploadRef.current = { key: null, documentId: null, versionId: null };
    cancelRequestedRef.current = false;
    pollFailureStreakRef.current = 0;
    pendingFileRef.current = null;
    setFileName(null);
    setFileSize(null);
    setUploadPercent(null);
    setUploadPaused(false);
    setError(null);
    setJob(null);
    setStage("idle");
    const files = Object.keys(uppy.getState().files);
    for (const fileId of files) {
      uppy.removeFile(fileId);
    }
  }, [uppy]);

  useEffect(() => {
    return () => {
      pendingFileRef.current = null;
    };
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFileRef = useRef<File | null>(null);
  const openFilePicker = useCallback(() => {
    setStage("selecting");
    setError(null);
    requestAnimationFrame(() => fileInputRef.current?.click());
  }, []);

  const handleFileSelected = useCallback(
    async (file: File | null) => {
      if (!file) {
        setStage("idle");
        return;
      }
      if (!isSupportedArchiveName(file.name)) {
        setError(
          t`Only ${ARCHIVE_EXTENSIONS} archives are supported for auto-unzip.`,
        );
        setStage("failed");
        return;
      }
      if (file.size > UNZIP_MAX_UPLOAD_BYTES) {
        setError(t`This file is larger than the 1.5 GB limit for auto-unzip.`);
        setStage("failed");
        return;
      }
      if (file.size === 0) {
        setError(t`This ZIP file is empty.`);
        setStage("failed");
        return;
      }

      pendingFileRef.current = file;
      setFileName(file.name);
      setFileSize(file.size);
      setStage("validating");
      setUploadPercent(0);
      setError(null);

      try {
        uppy.addFile({
          name: file.name,
          type: file.type || "application/zip",
          data: file,
        });
        setStage("uploading");
        await uppy.upload();
      } catch (addError) {
        console.error("[auto-unzip] addFile failed", addError);
        setError(
          t`Could not start the upload. Please try again or use a different ZIP file.`,
        );
        setStage("failed");
      }
    },
    [t, uppy],
  );

  const createJobFromKey = useCallback(
    async (key: string) => {
      if (createJobInFlightRef.current || uploadRef.current.documentId) {
        return;
      }
      createJobInFlightRef.current = true;
      try {
        setStage("uploaded");
        const ctx = contextRef.current;
        const tagIds = ctx.tagIds
          .map((tagId) => (typeof tagId === "string" ? tagId.trim() : ""))
          .filter((tagId) => tagId.length > 0);
        const result = await createUnzipUploadJob({
          organizationId: asOrganizationId(ctx.organizationId),
          key,
          fileName: ctx.fileName ?? "archive.zip",
          fileSize: ctx.fileSize ?? 0,
          contentType: "application/zip",
          destinationFolderId: ctx.folderId ?? null,
          dataRoomId: ctx.dataRoomId ? asDataroomId(ctx.dataRoomId) : null,
          libraryVisible: ctx.alsoInLibrary,
          tagIds: tagIds.length > 0 ? tagIds : undefined,
        });
        if (!result.success) {
          setError(result.error);
          setStage("failed");
          return;
        }
        cancelRequestedRef.current = false;
        uploadRef.current.documentId = result.data.documentId;
        uploadRef.current.versionId = result.data.versionId;
        setStage("extracting");
        setPollTick((n) => n + 1);
      } catch (actionError) {
        console.error("[auto-unzip] create job failed", actionError);
        setError(t`Failed to start extraction. Please try again.`);
        setStage("failed");
      } finally {
        createJobInFlightRef.current = false;
      }
    },
    [t],
  );

  useEffect(() => {
    const handleUploadProgress = (
      _file: { id: string } | undefined,
      progress: {
        bytesUploaded?: number | null | undefined;
        bytesTotal?: number | null | undefined;
      },
    ) => {
      const total = progress.bytesTotal;
      const uploaded = progress.bytesUploaded;
      if (total && total > 0 && uploaded != null) {
        setUploadPercent(Math.min(100, Math.round((uploaded / total) * 100)));
      }
    };

    const handleOverallProgress = (percentage: number) => {
      if (percentage > 0) setUploadPercent(Math.round(percentage));
    };

    const handleUploadSuccess = async (
      file: { uploadURL?: string | null | undefined } | undefined,
      response: { uploadURL?: string | null | undefined } | undefined,
    ) => {
      const url = response?.uploadURL ?? file?.uploadURL;
      if (!url) {
        setError(
          t`Upload completed but the file could not be verified. Please try again.`,
        );
        setStage("failed");
        return;
      }
      const key = decodeTusKey(url);
      if (!key) {
        setError(
          t`Upload completed but the file could not be verified. Please try again.`,
        );
        setStage("failed");
        return;
      }
      uploadRef.current.key = key;
      setUploadPercent(100);
      setStage("uploaded");
      await createJobFromKey(key);
    };

    const handleUploadError = (
      _file: { id: string } | undefined,
      err: { message?: string | undefined } | undefined,
    ) => {
      console.error("[auto-unzip] upload failed", err);
      const message =
        err?.message ?? t`Upload failed. Check your connection and try again.`;
      setError(message);
      setUploadPaused(false);
      setStage("failed");
    };

    const handlePause = () => setUploadPaused(true);
    const handleResume = () => setUploadPaused(false);

    uppy.on("upload-progress", handleUploadProgress);
    uppy.on("progress", handleOverallProgress);
    const handleUploadSuccessVoid = voidCallback(handleUploadSuccess);
    uppy.on("upload-success", handleUploadSuccessVoid);
    uppy.on("upload-error", handleUploadError);
    uppy.on("pause-all", handlePause);
    uppy.on("resume-all", handleResume);

    return () => {
      uppy.off("upload-progress", handleUploadProgress);
      uppy.off("progress", handleOverallProgress);
      uppy.off("upload-success", handleUploadSuccessVoid);
      uppy.off("upload-error", handleUploadError);
      uppy.off("pause-all", handlePause);
      uppy.off("resume-all", handleResume);
    };
  }, [uppy, t, createJobFromKey]);

  const pauseUpload = useCallback(async () => {
    const files = Object.keys(uppy.getState().files);
    for (const id of files) uppy.pauseResume(id);
  }, [uppy]);

  const resumeUpload = useCallback(async () => {
    const files = Object.keys(uppy.getState().files);
    for (const id of files) uppy.pauseResume(id);
    void uppy.upload();
  }, [uppy]);

  const cancelUpload = useCallback(async () => {
    const files = Object.keys(uppy.getState().files);
    const tus = uppy.getPlugin("Tus") as
      | {
          cancelUpload?:
            ((fileId: string, shouldRemove?: boolean) => void) | undefined;
        }
      | undefined;
    for (const id of files) {
      tus?.cancelUpload?.(id, true);
      uppy.removeFile(id);
    }
    setStage("cancelled");
    setUploadPercent(null);
    setUploadPaused(false);
  }, [uppy]);

  /** Flags the job so the task rolls back. */
  const cancelJob = useCallback(async () => {
    const { documentId } = uploadRef.current;
    if (!documentId) return;
    try {
      const result = await cancelUnzipUpload({
        organizationId: asOrganizationId(contextRef.current.organizationId),
        documentId: asDocumentId(documentId),
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      cancelRequestedRef.current = true;
      setStage("cancelled");
      void invalidateContent();
    } catch (cancelError) {
      console.error("[auto-unzip] cancel failed", cancelError);
      setError(t`Failed to cancel the extraction. Please try again.`);
    }
  }, [invalidateContent, t]);

  const retryUpload = useCallback(async () => {
    const pending = pendingFileRef.current;
    if (pending) {
      const files = Object.keys(uppy.getState().files);
      for (const fileId of files) uppy.removeFile(fileId);
      await handleFileSelected(pending);
      return;
    }
    setError(t`Please select the ZIP file again.`);
    setStage("failed");
  }, [handleFileSelected, t, uppy]);

  const retryJob = useCallback(async () => {
    const { documentId } = uploadRef.current;
    if (!documentId) return;
    setError(null);
    setJob(null);
    try {
      const result = await retryUnzipUpload({
        organizationId: asOrganizationId(contextRef.current.organizationId),
        documentId: asDocumentId(documentId),
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      cancelRequestedRef.current = false;
      pollFailureStreakRef.current = 0;
      setStage("extracting");
      setPollTick((n) => n + 1);
      void invalidateContent();
    } catch (retryError) {
      console.error("[auto-unzip] retry failed", retryError);
      setError(t`Failed to restart extraction. Please try again.`);
    }
  }, [invalidateContent, t]);

  /** Discard the orphaned upload after a failed job creation. */
  const discardUpload = useCallback(async () => {
    const { key } = uploadRef.current;
    if (key) {
      try {
        await discardUnzipUpload({
          organizationId: asOrganizationId(contextRef.current.organizationId),
          key,
        });
      } catch {
        // Best-effort: never mask the original error.
      }
    }
    reset();
  }, [reset]);

  useEffect(() => {
    if (stage !== "completed" && stage !== "partial") return;
    void invalidateContent();
  }, [stage, invalidateContent]);

  const announcedCompletionRef = useRef<string | null>(null);
  useEffect(() => {
    if (stage !== "completed" && stage !== "partial") return;
    const documentId = uploadRef.current.documentId ?? "";
    const key = `${documentId}:${stage}`;
    if (announcedCompletionRef.current === key) return;
    announcedCompletionRef.current = key;
    const extracted = job?.extractedFiles ?? 0;
    if (stage === "completed") {
      toast.success(t`Extraction complete: ${extracted} file(s) extracted.`, {
        description: t`Check the "All Documents" list for your new files.`,
      });
    } else {
      toast.warning(t`Extraction finished with some issues.`, {
        description: t`Review the summary for skipped or failed files.`,
      });
    }
  }, [stage, job, t]);

  useEffect(() => {
    if (stage === "idle") announcedCompletionRef.current = null;
  }, [stage]);

  return {
    isOpen,
    openModal,
    closeModal,
    reset,
    stage,
    fileName,
    fileSize,
    uploadPercent,
    uploadPaused,
    error,
    job,
    alsoInLibrary,
    setAlsoInLibrary,
    openFilePicker,
    handleFileSelected,
    fileInputRef,
    pauseUpload,
    resumeUpload,
    cancelUpload,
    cancelJob,
    retryUpload,
    retryJob,
    discardUpload,
  };
}
export type AutoUnzip = ReturnType<typeof useAutoUnzip>;
