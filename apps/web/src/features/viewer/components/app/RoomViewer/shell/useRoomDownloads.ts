"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";

import { previewHasDownloadable } from "@/features/datarooms";
import type { DataroomPreview } from "@/features/datarooms/server";
import { useDownloadGuard } from "@/features/viewer/components/app/_hooks/useDownloadGuard";
import { usePreviewMode } from "@/features/viewer/components/app/hooks/data/download/usePreviewMode";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { downloadFile } from "@/lib/utils/file/downloadFile";
import { queueExportJob } from "@/lib/utils/toastQueuedExport";

import { useLiveViewAssetToken } from "../../hooks/data/download/useLiveViewAssetToken";
import { useBulkExportNotifyEmail } from "../../hooks/data/useBulkExportNotifyEmail";

interface RoomDownloadsArgs {
  linkId: string;
  viewerEmail?: string | null | undefined;
  isPreview: boolean;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  previewData?: DataroomPreview | null | undefined;
  enableIndexFile?: boolean | undefined;
}

export function useRoomDownloads({
  linkId,
  viewerEmail,
  isPreview,
  viewId,
  viewAssetToken,
  previewData,
  enableIndexFile = false,
}: RoomDownloadsArgs) {
  const messages = useViewerMessages();
  const preview = usePreviewMode(isPreview);
  const { i18n } = useLingui();
  const { guardDownload } = useDownloadGuard();
  const { resolveNotifyEmail, exportEmailDialog } =
    useBulkExportNotifyEmail(viewerEmail);

  const [liveToken] = useLiveViewAssetToken(linkId, viewAssetToken);

  const hasDownloadableItems = React.useMemo(() => {
    if (isPreview) return false;
    if (previewData?.permissions.allowDownload !== true) return false;
    return previewHasDownloadable(previewData);
  }, [previewData, isPreview]);

  const handleBulkDownload = React.useCallback(async () => {
    if (preview.block()) return;
    if (!viewId) {
      toast.error(messages.viewSessionNotFound);
      return;
    }

    if (!hasDownloadableItems) {
      toast.error(messages.dataroomNoDownloadable);
      return;
    }

    let notify: { email: string; emailOptIn: boolean };
    try {
      notify = await resolveNotifyEmail();
    } catch {
      return;
    }

    const token = liveToken;
    if (!token) {
      toast.error(messages.viewSessionNotFound);
      return;
    }

    void queueExportJob({
      endpoint: "/api/links/download/bulk",
      body: {
        linkId,
        viewId,
        assetToken: token,
        notifyEmail: notify.email || undefined,
        emailOptIn: notify.emailOptIn,
      },
      surface: "viewer",
      translate: (message) => i18n._(message),
    }).catch(() => undefined);
  }, [
    preview,
    viewId,
    liveToken,
    hasDownloadableItems,
    linkId,
    i18n,
    messages.viewSessionNotFound,
    messages.dataroomNoDownloadable,
    resolveNotifyEmail,
  ]);

  const handleIndexDownload = React.useCallback(
    (format: ExportFormat) => {
      if (preview.block()) return;
      if (!viewId) {
        toast.error(messages.viewSessionNotFound);
        return;
      }
      if (!enableIndexFile || !hasDownloadableItems) {
        toast.error(messages.downloadNotAllowed);
        return;
      }

      const formatLabel =
        format === "xlsx"
          ? messages.formatExcel
          : format === "csv"
            ? messages.formatCsv
            : messages.formatJson;

      void guardDownload(async () => {
        const token = liveToken;
        if (!token) {
          toast.error(messages.viewSessionNotFound);
          return;
        }
        const downloadPromise = downloadFile({
          endpoint: "/api/links/index-file",
          body: {
            linkId,
            viewId,
            assetToken: token,
            format,
          },
        });

        toast.promise(downloadPromise, {
          loading: messages.generatingIndex(formatLabel),
          success: messages.indexDownloaded(formatLabel),
          error: (error) =>
            error instanceof Error
              ? error.message
              : messages.failedGenerateIndex(formatLabel),
        });

        await downloadPromise;
      }).catch(() => {});
    },
    [
      preview,
      viewId,
      liveToken,
      enableIndexFile,
      hasDownloadableItems,
      messages,
      linkId,
      guardDownload,
    ],
  );

  return {
    hasDownloadableItems,
    handleBulkDownload,
    handleIndexDownload,
    resolveNotifyEmail,
    exportEmailDialog,
  };
}
