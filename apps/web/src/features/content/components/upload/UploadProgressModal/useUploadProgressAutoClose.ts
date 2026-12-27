"use client";

import { useEffect, useEffectEvent } from "react";
import type Uppy from "@uppy/core";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";

import type { FileProgress } from "./fileProgress";

type AutoCloseOptions = {
  uppy: Uppy<UploadMeta, UploadBody>;
  isOpen: boolean;
  files: FileProgress[];
  onClose: () => void;
};

export function useUploadProgressAutoClose({
  uppy,
  isOpen,
  files,
  onClose,
}: AutoCloseOptions) {
  const onAutoClose = useEffectEvent(() => {
    files.forEach((file) => {
      if (file.status === "complete" || file.status === "cancelled") {
        uppy.removeFile(file.id);
      }
    });
    onClose();
  });

  useEffect(() => {
    if (!isOpen) return;

    const allComplete =
      files.length > 0 &&
      files.every(
        (f) =>
          f.status === "complete" ||
          f.status === "error" ||
          f.status === "cancelled",
      );

    // Errors keep the modal open: removing them would destroy the retry
    // path and hide the failure the user needs to act on.
    const hasErrors = files.some((f) => f.status === "error");
    if (!allComplete || hasErrors) return undefined;
    const timer = setTimeout(() => {
      onAutoClose();
    }, 3000);
    return () => clearTimeout(timer);
  }, [files, isOpen]);
}
