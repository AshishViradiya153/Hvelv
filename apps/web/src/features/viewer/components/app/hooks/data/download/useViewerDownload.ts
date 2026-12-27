"use client";

import { useCallback } from "react";
import { toast } from "sonner";

import { useOptionalViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { useDownloadGuard } from "@/features/viewer/components/app/hooks/../_hooks/useDownloadGuard";
import { downloadFile } from "@/lib/utils/file/downloadFile";

import { useViewerMessages } from "../useViewerMessages";
import { useDownloadActionKey } from "./useDownloadActionKey";
import { useLiveViewAssetToken } from "./useLiveViewAssetToken";
import { usePreviewMode } from "./usePreviewMode";

export interface DownloadOptions {
  linkId: string;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  documentId?: string | undefined;
  allowDownload: boolean;
  isPreview: boolean;
  messages?:
    | {
        loading: string;
        success: string;
        error: string;
      }
    | undefined;
}

export function useViewerDownload(opts: DownloadOptions) {
  const session = useOptionalViewerSession();
  const linkId = opts.linkId || session?.linkId || "";
  const viewId = opts.viewId ?? session?.viewId;
  const staticToken =
    opts.viewAssetToken ?? session?.viewAssetToken ?? undefined;
  // The SSR token is short-lived; follow the remint store so downloads
  // after expiry use the live cookie-backed token (room-download parity).
  const [viewAssetToken] = useLiveViewAssetToken(linkId, staticToken);
  const documentId = opts.documentId ?? session?.documentId;
  const allowDownload = opts.allowDownload;
  const customMessages = opts.messages;
  const fallback = useViewerMessages();
  const preview = usePreviewMode(opts.isPreview);
  const { isDownloading, guardDownload } = useDownloadGuard();
  const { start, clear } = useDownloadActionKey();

  const messages = {
    loading: customMessages?.loading ?? fallback.downloadingFile,
    success: customMessages?.success ?? fallback.fileDownloaded,
    error: customMessages?.error ?? fallback.failedDownloadFile,
  };

  const handleDownload = useCallback(() => {
    if (preview.block()) return;
    if (!allowDownload) {
      toast.error(fallback.downloadNotAllowed);
      return;
    }
    if (!viewId || !documentId || !viewAssetToken) {
      toast.error(fallback.viewSessionNotFound);
      return;
    }

    void guardDownload(async () => {
      const action = start();
      try {
        const downloadPromise = downloadFile({
          endpoint: "/api/links/download",
          body: {
            linkId,
            viewId,
            documentId,
            assetToken: viewAssetToken,
            downloadActionId: action.id,
            eventTime: action.eventTime,
          },
        });
        toast.promise(downloadPromise, {
          loading: messages.loading,
          success: messages.success,
          error: (error) =>
            error instanceof Error ? error.message : messages.error,
        });
        await downloadPromise;
      } finally {
        clear();
      }
    }).catch(() => {});
  }, [
    start,
    clear,
    preview,
    allowDownload,
    viewId,
    viewAssetToken,
    documentId,
    linkId,
    guardDownload,
    messages.loading,
    messages.success,
    messages.error,
    fallback.downloadNotAllowed,
    fallback.viewSessionNotFound,
  ]);

  return { handleDownload, isDownloading, guardDownload };
}
