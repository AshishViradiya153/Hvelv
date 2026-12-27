"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  planExtensions,
  useDocCapGate,
  useFolderGate,
} from "@/features/billing";
import { useActiveOrganization } from "@/features/organization";
import type { useUppy } from "@/hooks/upload/uppyContext";
import { getUploadNote } from "@/lib/constants/fileTypes";
import { hasNestedPaths } from "@/lib/utils/upload/paths";

import type { FileWithRelativePath } from "./folderTraversal";

// Uppy file source identifier (technical value, not UI copy).
const LOCAL_SOURCE = "Local";

interface DropUploadOptions {
  organizationSlug: string;
  dataRoomId?: string | undefined;
  uppy: ReturnType<typeof useUppy>["uppy"];
  activeOrganization: ReturnType<
    typeof useActiveOrganization
  >["activeOrganization"];
  openUploadProgress: ReturnType<typeof useUppy>["openUploadProgress"];
  contextExts: ReturnType<typeof useUppy>["planExtensions"];
  tr: MsgTr;
}

export function useDropUpload({
  organizationSlug,
  dataRoomId,
  uppy,
  activeOrganization,
  openUploadProgress,
  contextExts,
  tr,
}: DropUploadOptions) {
  const {
    ready: gateReady,
    fmMode,
    allowNested,
    LimitDialog: FolderLimitDialog,
  } = useFolderGate(organizationSlug, { bypass: Boolean(dataRoomId) });
  const {
    guard: docGuard,
    dataReady: docReady,
    LimitDialog: DocLimitDialog,
  } = useDocCapGate({
    organizationSlug,
    dataRoomId,
    enabled: Boolean(organizationSlug),
  });
  const pendingFilesRef = useRef<FileWithRelativePath[] | null>(null);
  const skippedBundlesRef = useRef<Set<string>>(new Set());

  const uploadNote = useMemo(
    () => getUploadNote(tr, contextExts ?? planExtensions(null)),
    [tr, contextExts],
  );

  const processFiles = useCallback(
    async (filesToAdd: FileWithRelativePath[]) => {
      if (!uppy || !activeOrganization?.id) return;

      uppy.addFiles(
        filesToAdd.map((file) => ({
          name: file.name,
          type: file.type,
          data: file,
          source: LOCAL_SOURCE,
          meta: {
            organizationId: activeOrganization.id,
            relativePath: file.relativePath || null,
          },
        })),
      );

      const stateAfterAdd = uppy.getState();
      const filesAfterAdd = Object.keys(stateAfterAdd.files).length;
      if (filesAfterAdd === 0) return;

      openUploadProgress();

      try {
        await uppy.upload();
      } catch (uploadError) {
        console.error("Upload error:", uploadError);
      }
    },
    [uppy, activeOrganization, openUploadProgress],
  );

  const tryProcessPending = useCallback(() => {
    if (!uppy || !pendingFilesRef.current) return;

    const files = pendingFilesRef.current;
    const hasStructure = hasNestedPaths(files);

    if (hasStructure && !gateReady) return;

    pendingFilesRef.current = null;

    if (!allowNested(hasStructure)) return;

    void processFiles(files);
  }, [uppy, gateReady, allowNested, processFiles]);

  useEffect(() => {
    tryProcessPending();
  }, [tryProcessPending]);

  return {
    gateReady,
    fmMode,
    allowNested,
    FolderLimitDialog,
    docReady,
    docGuard,
    DocLimitDialog,
    uploadNote,
    pendingFilesRef,
    skippedBundlesRef,
    processFiles,
    tryProcessPending,
  };
}
