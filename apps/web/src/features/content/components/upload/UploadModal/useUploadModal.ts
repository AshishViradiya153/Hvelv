"use client";

import { useRef, type RefObject } from "react";
import Uppy from "@uppy/core";

import type { RoomTreeRef } from "@/features/datarooms";
import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";

import type { UploadResultType } from "./uploadMetadata";
import { useUploadModalBatchState } from "./useUploadModalBatchState";
import { useUploadModalCloseCleanup } from "./useUploadModalCloseCleanup";
import { useUploadModalComplete } from "./useUploadModalComplete";
import { useUploadModalEvents } from "./useUploadModalEvents";
import { useUploadModalFilesAdded } from "./useUploadModalFilesAdded";
import { useUploadModalMaps } from "./useUploadModalMaps";
import { useUploadModalTimers } from "./useUploadModalTimers";

type UploadModalOptions = {
  isOpen: boolean;
  onClose: () => void;
  closeOnUploadStart?: boolean | undefined;
  uppy: Uppy<UploadMeta, UploadBody> | null;
  usesProvidedUppy: boolean;
  folderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  treeRef?: React.RefObject<RoomTreeRef | null> | undefined;
  skipDocumentCreation?: boolean | undefined;
  onUploadComplete?:
    ((result: UploadResultType) => void | Promise<void>) | undefined;
  activeOrganization: {
    id: string;
    slug: string;
    region?: string | null | undefined;
  } | null;
  roomOnlyUploads: boolean | null | undefined;
  gateReady: boolean;
  allowNested: (nested: boolean) => boolean;
  externalPageCountMapRef: RefObject<Map<string, number | null>> | null;
  externalSheetNamesMapRef: RefObject<Map<string, string[]>> | null;
  globalPageCountMapRef: RefObject<Map<string, number | null>>;
};

export function useUploadModal({
  isOpen,
  onClose,
  closeOnUploadStart,
  uppy,
  usesProvidedUppy,
  folderId,
  dataRoomId,
  space,
  treeRef,
  skipDocumentCreation,
  onUploadComplete,
  activeOrganization,
  roomOnlyUploads,
  gateReady,
  allowNested,
  externalPageCountMapRef,
  externalSheetNamesMapRef,
  globalPageCountMapRef,
}: UploadModalOptions) {
  const {
    scheduleTimeout,
    cancelScheduledTimeout,
    clearAllScheduledTimeouts,
    modalCloseCleanupTimerRef,
  } = useUploadModalTimers();
  const uploadJustStartedRef = useRef(false);
  const { activePageCountMapRef, activeSheetNamesMapRef } = useUploadModalMaps({
    externalPageCountMapRef,
    externalSheetNamesMapRef,
    usesProvidedUppy,
    globalPageCountMapRef,
  });
  const {
    alsoInLibrary,
    setAlsoInLibraryForBatch,
    alsoInLibraryRef,
    batchLibraryVisibleRef,
    newFilePermsOpen,
    setNewFilePermsOpen,
    pendingPermDocs,
    setPendingPermDocs,
    newFilePermissionsLinks,
    setNewFilePermissionsLinks,
    activeTagId,
  } = useUploadModalBatchState({
    isOpen,
    dataRoomId,
    roomOnlyUploads,
  });
  const { onFilesAdded } = useUploadModalFilesAdded({
    uppy,
    usesProvidedUppy,
    gateReady,
    allowNested,
    activePageCountMapRef,
    activeSheetNamesMapRef,
  });
  const { onComplete } = useUploadModalComplete({
    uppy,
    onUploadComplete,
    skipDocumentCreation,
    folderId,
    dataRoomId,
    space,
    treeRef,
    activeOrganization,
    activeTagId,
    batchLibraryVisibleRef,
    activePageCountMapRef,
    activeSheetNamesMapRef,
    onClose,
    scheduleTimeout,
    setNewFilePermsOpen,
    setPendingPermDocs,
    setNewFilePermissionsLinks,
  });
  useUploadModalEvents({
    uppy,
    onClose,
    closeOnUploadStart,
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
  });
  useUploadModalCloseCleanup({
    isOpen,
    uppy,
    activePageCountMapRef,
    activeSheetNamesMapRef,
    scheduleTimeout,
    cancelScheduledTimeout,
    modalCloseCleanupTimerRef,
    uploadJustStartedRef,
  });

  return {
    alsoInLibrary,
    setAlsoInLibraryForBatch,
    newFilePermsOpen,
    setNewFilePermsOpen,
    pendingPermDocs,
    setPendingPermDocs,
    newFilePermissionsLinks,
    setNewFilePermissionsLinks,
  };
}
