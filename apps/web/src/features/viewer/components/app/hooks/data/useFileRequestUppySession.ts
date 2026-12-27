"use client";

import * as React from "react";
import Uppy, { type UploadResult, type UppyFile } from "@uppy/core";

import type { PlanFileMsgs } from "@/features/billing";
import { createUppy, destroyUppy } from "@/features/sharing";
import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { hasActiveUploads } from "@/lib/utils/upload/uppyState";

type FolderDisabledToast = { title: string; description: string };

type UppySessionHandlers = {
  onComplete: (result: UploadResult<UploadMeta, UploadBody>) => void;
  onRestrictionFailed: (
    file: UppyFile<UploadMeta, UploadBody> | undefined,
    error: Error,
  ) => void;
  onFileAdded: (
    uppy: Uppy<UploadMeta, UploadBody>,
    file: UppyFile<UploadMeta, UploadBody>,
  ) => void;
  onFilesAdded: () => void;
  onUpload: (uppy: Uppy<UploadMeta, UploadBody>) => void;
};

/** Parents own chrome and completion handling. */
export function useFileRequestUppySession(options: {
  enabled: boolean;
  linkId: string;
  tusEndpoint: string;
  allowFolderUpload: boolean;
  extensions: readonly string[];
  /** Plan max file size in bytes (0 = unknown plan; restriction skipped). */
  maxFileSize?: number | undefined;
  activeUploadExtensions: readonly string[];
  folderDisabledToast: FolderDisabledToast;
  planMessages: PlanFileMsgs;
  locale: string;
  doNotCloseTab: string;
  isUploadProgressOpen: boolean;
  handlers: UppySessionHandlers;
}): {
  uppy: Uppy<UploadMeta, UploadBody> | null;
  isUploading: boolean;
} {
  const {
    enabled,
    linkId,
    tusEndpoint,
    allowFolderUpload,
    extensions,
    maxFileSize,
    activeUploadExtensions,
    folderDisabledToast,
    planMessages,
    locale,
    doNotCloseTab,
    isUploadProgressOpen,
    handlers,
  } = options;

  const [uppy, setUppy] = React.useState<Uppy<UploadMeta, UploadBody> | null>(
    null,
  );
  const [isUploading, setIsUploading] = React.useState(false);
  const setPlanExtensionsRef = React.useRef<
    ((nextExtensions: readonly string[]) => void) | null
  >(null);
  const handlersRef = React.useRef(handlers);
  React.useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  React.useEffect(() => {
    if (!enabled) return;

    const {
      uppy: instance,
      dispose,
      setPlanExtensions,
    } = createUppy({
      tusEndpoint,
      dropTarget: typeof document !== "undefined" ? document.body : undefined,
      allowFolderUpload,
      folderDisabledToast,
      extensions,
      maxFileSize,
      messages: planMessages,
    });
    setPlanExtensionsRef.current = setPlanExtensions;
    queueMicrotask(() => setUppy(instance));

    const onComplete = (result: UploadResult<UploadMeta, UploadBody>) => {
      handlersRef.current.onComplete(result);
    };
    const onRestrictionFailed = (
      file: UppyFile<UploadMeta, UploadBody> | undefined,
      error: Error,
    ) => {
      handlersRef.current.onRestrictionFailed(file, error);
    };
    const onFileAdded = (file: UppyFile<UploadMeta, UploadBody>) => {
      handlersRef.current.onFileAdded(instance, file);
    };
    const onFilesAdded = () => {
      handlersRef.current.onFilesAdded();
    };
    const onUpload = () => {
      handlersRef.current.onUpload(instance);
    };

    instance.on("restriction-failed", onRestrictionFailed);
    instance.on("file-added", onFileAdded);
    instance.on("files-added", onFilesAdded);
    instance.on("upload", onUpload);
    instance.on("complete", onComplete);

    return () => {
      instance.off("restriction-failed", onRestrictionFailed);
      instance.off("file-added", onFileAdded);
      instance.off("files-added", onFilesAdded);
      instance.off("upload", onUpload);
      instance.off("complete", onComplete);
      destroyUppy(instance, dispose);
      setPlanExtensionsRef.current = null;
      queueMicrotask(() => setUppy(null));
    };
  }, [
    enabled,
    linkId,
    tusEndpoint,
    allowFolderUpload,
    extensions,
    maxFileSize,
    locale,
    folderDisabledToast,
    planMessages,
  ]);

  React.useEffect(() => {
    setPlanExtensionsRef.current?.(activeUploadExtensions);
  }, [activeUploadExtensions]);

  const uppyMissing = !uppy;
  const [prevUppyMissing, setPrevUppyMissing] = React.useState(uppyMissing);
  if (uppyMissing !== prevUppyMissing) {
    setPrevUppyMissing(uppyMissing);
    if (uppyMissing) setIsUploading(false);
  }

  React.useEffect(() => {
    if (!uppy) {
      return;
    }
    const updateUploading = () => {
      setIsUploading(hasActiveUploads(uppy));
    };
    updateUploading();
    uppy.on("state-update", updateUploading);
    uppy.on("upload", updateUploading);
    uppy.on("upload-progress", updateUploading);
    uppy.on("upload-success", updateUploading);
    uppy.on("upload-error", updateUploading);
    uppy.on("complete", updateUploading);
    uppy.on("cancel-all", updateUploading);
    return () => {
      uppy.off("state-update", updateUploading);
      uppy.off("upload", updateUploading);
      uppy.off("upload-progress", updateUploading);
      uppy.off("upload-success", updateUploading);
      uppy.off("upload-error", updateUploading);
      uppy.off("complete", updateUploading);
      uppy.off("cancel-all", updateUploading);
    };
  }, [uppy]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isUploading && !isUploadProgressOpen) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      // preventDefault() is the standard way to show the leave-site prompt;
      // `returnValue` is deprecated.
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [isUploading, isUploadProgressOpen, doNotCloseTab]);

  return { uppy, isUploading };
}
