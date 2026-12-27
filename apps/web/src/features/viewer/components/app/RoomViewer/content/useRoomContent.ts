"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { folderHasDownloadable, useHasPublishedQA } from "@/features/datarooms";
import type { DataroomPreview } from "@/features/datarooms/server";
import { useDownloadGuard } from "@/features/viewer/components/app/_hooks/useDownloadGuard";
import { usePreviewMode } from "@/features/viewer/components/app/hooks/data/download/usePreviewMode";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { downloadFile } from "@/lib/utils/file/downloadFile";
import { queueExportJob } from "@/lib/utils/toastQueuedExport";

import { useDownloadActionKey } from "../../hooks/data/download/useDownloadActionKey";
import { useLiveViewAssetToken } from "../../hooks/data/download/useLiveViewAssetToken";

export interface RoomContentArgs {
  previewData: DataroomPreview;
  linkId: string;
  viewId?: string | undefined;
  isPreview?: boolean | undefined;
  previewToken?: string | null | undefined;
  viewAssetToken?: string | null | undefined;
  isAwaitingPreview?: boolean | undefined;
  exportNotifyEmail: () => Promise<{ email: string; emailOptIn: boolean }>;
}

export function useRoomContent({
  previewData,
  linkId,
  viewId,
  isPreview,
  previewToken,
  viewAssetToken,
  isAwaitingPreview,
  exportNotifyEmail,
}: RoomContentArgs) {
  const messages = useViewerMessages();
  const preview = usePreviewMode(isPreview);
  const { i18n } = useLingui();
  const [isAskOpen, setAskOpen] = React.useState(false);
  const [isViewQAOpen, setViewQAOpen] = React.useState(false);
  const onCloseAskQuestionDialog = React.useCallback(
    () => setAskOpen(false),
    [],
  );
  const onCloseViewQADialog = React.useCallback(() => setViewQAOpen(false), []);

  const { isDownloading, guardDownload } = useDownloadGuard();
  const { start, clear } = useDownloadActionKey();

  // Live Bearer shared with the downloads remint loop (see useRoomDownloads).
  const [liveToken] = useLiveViewAssetToken(linkId, viewAssetToken);

  const downloadableByDocumentId = React.useMemo(() => {
    const map = new Map<string, boolean>();
    for (const docs of Object.values(previewData.documentsByFolder)) {
      for (const doc of docs)
        map.set(doc.document.id, doc.permissions.canDownload);
    }
    return map;
  }, [previewData]);

  const handleDownload = React.useCallback(
    (documentId: string) => {
      if (preview.block()) return;
      if (!viewId) {
        toast.error(messages.viewSessionNotFound);
        return;
      }
      if (downloadableByDocumentId.get(documentId) === false) {
        toast.error(messages.downloadNotAllowed);
        return;
      }

      void guardDownload(async () => {
        const token = liveToken;
        if (!token) {
          toast.error(messages.viewSessionNotFound);
          return;
        }
        const action = start();
        try {
          const downloadPromise = downloadFile({
            endpoint: "/api/links/download",
            body: {
              linkId,
              viewId,
              documentId,
              assetToken: token,
              downloadActionId: action.id,
              eventTime: action.eventTime,
            },
          });

          toast.promise(downloadPromise, {
            loading: messages.downloadingFile,
            success: messages.fileDownloaded,
            error: (error) =>
              error instanceof Error
                ? error.message
                : messages.failedDownloadFile,
          });

          await downloadPromise;
        } finally {
          clear();
        }
      }, documentId).catch(() => {});
    },
    [
      linkId,
      viewId,
      liveToken,
      downloadableByDocumentId,
      preview,
      guardDownload,
      start,
      clear,
      messages,
    ],
  );

  const handleFolderDownload = React.useCallback(
    async (folderId: string) => {
      if (preview.block()) return;
      if (!viewId) {
        toast.error(messages.viewSessionNotFound);
        return;
      }

      if (!folderHasDownloadable(previewData, folderId)) {
        toast.error(messages.folderNoDownloadable);
        return;
      }

      void guardDownload(async () => {
        let notify: { email: string; emailOptIn: boolean };
        try {
          notify = await exportNotifyEmail();
        } catch {
          return;
        }

        const token = liveToken;
        if (!token) {
          toast.error(messages.viewSessionNotFound);
          return;
        }

        void queueExportJob({
          endpoint: "/api/links/download/dataroom-folder",
          body: {
            linkId,
            viewId,
            folderId,
            dataRoomId: previewData.dataroom.id,
            assetToken: token,
            notifyEmail: notify.email || undefined,
            emailOptIn: notify.emailOptIn,
          },
          surface: "viewer",
          translate: (message) => i18n._(message),
        }).catch(() => undefined);
      }, folderId);
    },
    [
      linkId,
      viewId,
      liveToken,
      previewData,
      preview,
      exportNotifyEmail,
      guardDownload,
      messages,
      i18n,
    ],
  );

  const { hasPublished: hasPublishedQA, isPending: isCheckingQA } =
    useHasPublishedQA({
      dataroomId: previewData.dataroom.id,
      linkId,
      assetToken: viewAssetToken,
      previewToken,
      enabled:
        Boolean(previewData.dataroom.id) &&
        !isAwaitingPreview &&
        Boolean(viewAssetToken || previewToken),
    });

  const enableQA = Boolean(previewData.dataroom.enableQA);

  const handleQAShortcut = React.useCallback(() => {
    if (hasPublishedQA) {
      setViewQAOpen(true);
    } else if (enableQA) {
      setAskOpen(true);
    }
  }, [hasPublishedQA, enableQA]);

  useKeyboardShortcut(["k"], handleQAShortcut, {
    // Reading a published thread is content; asking is an action.
    enabled: !preview.isPreview || hasPublishedQA,
  });

  return {
    isAskOpen,
    isViewQAOpen,
    onCloseAskQuestionDialog,
    onCloseViewQADialog,
    isDownloading,
    handleDownload,
    handleFolderDownload,
    hasPublishedQA,
    isCheckingQA,
    enableQA,
    handleQAShortcut,
  };
}
