"use client";

import { useEffect, useRef, type RefObject } from "react";
import Uppy from "@uppy/core";

import { setSectionInsertIntent } from "@/features/content/shared/tables/params/sectionIntent.ts";
import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";

import { MODAL_CLEANUP_DELAY } from "./uploadMetadata";

type CloseCleanupOptions = {
  isOpen: boolean;
  uppy: Uppy<UploadMeta, UploadBody> | null;
  activePageCountMapRef: RefObject<Map<string, number | null>>;
  activeSheetNamesMapRef: RefObject<Map<string, string[]>>;
  scheduleTimeout: (
    fn: () => void,
    delayMs: number,
  ) => ReturnType<typeof setTimeout>;
  cancelScheduledTimeout: (
    timerId: ReturnType<typeof setTimeout> | null,
  ) => void;
  modalCloseCleanupTimerRef: RefObject<ReturnType<typeof setTimeout> | null>;
  uploadJustStartedRef: RefObject<boolean>;
};

export function useUploadModalCloseCleanup({
  isOpen,
  uppy,
  activePageCountMapRef,
  activeSheetNamesMapRef,
  scheduleTimeout,
  cancelScheduledTimeout,
  modalCloseCleanupTimerRef,
  uploadJustStartedRef,
}: CloseCleanupOptions) {
  const prevIsOpenRef = useRef(isOpen);

  useEffect(() => {
    if (!uppy) return;

    const pageCountMap = activePageCountMapRef.current;
    const sheetNamesMap = activeSheetNamesMapRef.current;

    if (prevIsOpenRef.current && !isOpen) {
      if (uploadJustStartedRef.current) {
        uploadJustStartedRef.current = false;
        prevIsOpenRef.current = isOpen;
        return;
      }

      setSectionInsertIntent(null);

      const files = Object.values(uppy.getState().files);

      const settledFiles = files.filter(
        (file) =>
          file.progress.uploadComplete ||
          !file.progress.uploadStarted ||
          Boolean(file.error),
      );

      settledFiles.forEach((file) => {
        uppy.removeFile(file.id);
        pageCountMap.delete(file.id);
        sheetNamesMap.delete(file.id);
      });

      const remainingFiles = Object.values(uppy.getState().files);
      const hasActiveUploads =
        Object.keys(uppy.getState().currentUploads).length > 0;
      if (!hasActiveUploads && remainingFiles.length > 0) {
        modalCloseCleanupTimerRef.current = scheduleTimeout(() => {
          const stillHasActiveUploads =
            Object.keys(uppy.getState().currentUploads).length > 0;
          const stillHasFiles = Object.keys(uppy.getState().files).length > 0;

          const stillFiles = Object.values(uppy.getState().files);
          const allCompleted = stillFiles.every(
            (file) => file.progress.uploadComplete,
          );

          if (!stillHasActiveUploads && stillHasFiles && allCompleted) {
            uppy.cancelAll();
            uppy.clear();
            pageCountMap.clear();
            sheetNamesMap.clear();
          }
        }, MODAL_CLEANUP_DELAY);
      }
    } else if (isOpen) {
      cancelScheduledTimeout(modalCloseCleanupTimerRef.current);
    }

    prevIsOpenRef.current = isOpen;

    return () => {
      cancelScheduledTimeout(modalCloseCleanupTimerRef.current);
    };
  }, [
    cancelScheduledTimeout,
    isOpen,
    scheduleTimeout,
    uppy,
    activePageCountMapRef,
    activeSheetNamesMapRef,
    modalCloseCleanupTimerRef,
    uploadJustStartedRef,
  ]);
}
