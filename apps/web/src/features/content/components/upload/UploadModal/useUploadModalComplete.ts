"use client";

import { useRef, type RefObject } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import Uppy from "@uppy/core";
import { toast } from "sonner";

import type {
  NewFilePermDoc,
  NewFilePermLink,
} from "@/features/content/components/upload/NewFileLinkPermsSheet";
import { setUploadProcessing } from "@/features/content/components/upload/UploadProgressModal/fileProgress";
import { takeSectionInsertIntent } from "@/features/content/shared/tables/params/sectionIntent.ts";
import type { RoomTreeRef } from "@/features/datarooms";
import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { listApproveLinks } from "@/lib/actions/linkPerms";
import {
  invalidateOrgContent,
  invalidateRoomCaches,
} from "@/lib/query/invalidation";
import { settlePageCounts } from "@/lib/utils/upload/uppyPages";

import { buildPendingDocuments, createUploadBatch } from "./uploadBatch";
import {
  CLEANUP_DELAY_MS,
  FULL_CLEANUP_DELAY_MS,
  type UploadResultType,
} from "./uploadMetadata";

type UploadModalCompleteOptions = {
  uppy: Uppy<UploadMeta, UploadBody> | null;
  onUploadComplete?:
    ((result: UploadResultType) => void | Promise<void>) | undefined;
  skipDocumentCreation?: boolean | undefined;
  folderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  treeRef?: React.RefObject<RoomTreeRef | null> | undefined;
  activeOrganization: { id: string; slug: string } | null;
  activeTagId: string | null;
  batchLibraryVisibleRef: RefObject<boolean | undefined>;
  activePageCountMapRef: RefObject<Map<string, number | null>>;
  activeSheetNamesMapRef: RefObject<Map<string, string[]>>;
  onClose: () => void;
  scheduleTimeout: (
    fn: () => void,
    delayMs: number,
  ) => ReturnType<typeof setTimeout>;
  setNewFilePermsOpen: (open: boolean) => void;
  setPendingPermDocs: (documents: NewFilePermDoc[]) => void;
  setNewFilePermissionsLinks: (links: NewFilePermLink[]) => void;
};

export function useUploadModalComplete({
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
}: UploadModalCompleteOptions) {
  const { i18n } = useLingui();
  const inFlightRef = useRef(false);
  const handledKeysRef = useRef<Set<string>>(new Set());

  const queuedResultsRef = useRef<UploadResultType[]>([]);

  const processComplete = async (result: UploadResultType) => {
    if (!uppy) return;
    const allSuccessful = result.successful ?? [];
    const failed = result.failed ?? [];
    const successfulKeys = allSuccessful.map(
      (f) => f.uploadURL ?? `missing:${f.id}`,
    );
    if (
      successfulKeys.length > 0 &&
      successfulKeys.every((k) => handledKeysRef.current.has(k))
    ) {
      return;
    }
    const addedKeys = successfulKeys.filter(
      (k) => !handledKeysRef.current.has(k),
    );
    addedKeys.forEach((k) => handledKeysRef.current.add(k));
    setUploadProcessing(uppy, true);
    try {
      const hasSuccess = allSuccessful.length > 0;

      if (hasSuccess) {
        await settlePageCounts(
          uppy,
          allSuccessful.map((f) => f.id),
        );
      }

      if (onUploadComplete) {
        try {
          await onUploadComplete(result);
        } catch (error) {
          console.error("onUploadComplete callback failed:", error);
        }
      }

      let deferParentClose = false;
      let createdClientIds: Set<string> | null = null;

      if (!skipDocumentCreation && hasSuccess) {
        const organizationId = activeOrganization?.id;
        if (!organizationId) {
          addedKeys.forEach((k) => handledKeysRef.current.delete(k));
          toast.error(i18n._(msg`Organization not ready`));
          return;
        }

        const { documents, skipped } = buildPendingDocuments(allSuccessful, {
          activePageCountMapRef,
          activeSheetNamesMapRef,
        });
        if (skipped.length > 0) {
          toast.error(i18n._(msg`Uploaded but failed to save document`), {
            description: skipped.map((file) => file.name).join(", "),
          });
        }

        const sectionIntent = takeSectionInsertIntent();
        if (documents.length > 0) {
          let created: Awaited<ReturnType<typeof createUploadBatch>>["created"];
          try {
            const batch = await createUploadBatch({
              pendingDocuments: documents,
              destinationFolderId: folderId ?? null,
              dataRoomId,
              space,
              organizationId,
              libraryVisible: batchLibraryVisibleRef.current,
              tagId: activeTagId ?? undefined,
              treeRef,
              intoSectionId: sectionIntent?.intoSectionId ?? null,
              translate: (message) => i18n._(message),
            });
            created = batch.created;
            createdClientIds = new Set(created.map((d) => d.clientFileId));
            // Partial failures: unmark so a later retry can reprocess them.
            const keyByFileId = new Map(
              allSuccessful.map((file) => [
                file.id,
                file.uploadURL ?? `missing:${file.id}`,
              ]),
            );
            for (const failedId of batch.failedClientFileIds) {
              const failedKey = keyByFileId.get(failedId);
              if (failedKey) handledKeysRef.current.delete(failedKey);
            }
          } catch (error) {
            // Unmark and stop: keys stay retryable and files stay in Uppy
            // (the removeFile sweep below must not run for unsaved docs).
            addedKeys.forEach((k) => handledKeysRef.current.delete(k));
            console.error("Document creation failed:", error);
            return;
          }

          // Refresh in the background: the rows are already committed, so the
          // modal must not stay frozen at 100% waiting for a list refetch.
          if (activeOrganization.slug) {
            const slug = activeOrganization.slug;
            const refreshes = dataRoomId
              ? [
                  invalidateRoomCaches(slug, dataRoomId),
                  ...(batchLibraryVisibleRef.current
                    ? [invalidateOrgContent(slug)]
                    : []),
                ]
              : [invalidateOrgContent(slug)];
            void Promise.all(refreshes).catch((error: unknown) => {
              console.error("Post-upload refresh failed:", error);
            });
          }

          if (dataRoomId && created.length > 0 && activeOrganization.id) {
            const documentIds = created.map((d) => d.id);
            const prompt = await listApproveLinks({
              organizationId: activeOrganization.id,
              dataRoomId,
              documentIds,
            });

            if (prompt.success && prompt.data.links.length) {
              setPendingPermDocs(
                created.map((d) => ({
                  id: d.id,
                  name: d.name,
                  contentType: d.contentType,
                })),
              );
              setNewFilePermissionsLinks(prompt.data.links);
              setNewFilePermsOpen(true);
              deferParentClose = true;
            }
          }
        }
      }

      if (hasSuccess) {
        for (const file of allSuccessful) {
          // Only created documents lose their local handle; failed ones
          // stay in Uppy so the user can retry.
          if (!createdClientIds || createdClientIds.has(file.id)) {
            scheduleTimeout(() => {
              uppy.removeFile(file.id);
            }, CLEANUP_DELAY_MS);
          }

          activePageCountMapRef.current.delete(file.id);
          activeSheetNamesMapRef.current.delete(file.id);
        }
      }

      const totalFiles = allSuccessful.length + failed.length;
      const state = uppy.getState();

      const allFinished =
        totalFiles > 0 &&
        Object.keys(state.files).length === totalFiles &&
        Object.keys(state.currentUploads).length === 0;

      if (allFinished) {
        scheduleTimeout(() => {
          uppy.cancelAll();
          uppy.clear();
          activePageCountMapRef.current.clear();
          activeSheetNamesMapRef.current.clear();
        }, FULL_CLEANUP_DELAY_MS);
      }

      if (deferParentClose) return;
      onClose();
    } finally {
      setUploadProcessing(uppy, false);
    }
  };

  const handleUploadComplete = async (result: UploadResultType) => {
    if (!uppy) return;
    // Serialize completions: a batch finishing while another is creating
    // documents queues instead of being dropped with its bytes orphaned.
    if (inFlightRef.current) {
      queuedResultsRef.current.push(result);
      return;
    }
    inFlightRef.current = true;
    try {
      await processComplete(result);
      while (queuedResultsRef.current.length > 0) {
        const next = queuedResultsRef.current.shift();
        if (next) await processComplete(next);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  const onComplete = handleUploadComplete;

  return { onComplete };
}
