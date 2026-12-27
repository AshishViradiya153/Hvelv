"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { useOptionalDownloads, type DownloadOptions } from "@/features/viewer";
import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import {
  queuedExportMessage,
  queuedExportState,
} from "@/lib/utils/misc/exportQueueState";
import { getApiFolderDownloadUrl } from "@/lib/utils/routes/apiRoutes";

/** Minimal shape the download flow needs from a tree or table folder row. */
interface FolderDownloadTarget {
  id: string;
  name: string;
}

interface UseFolderDownloadOptions {
  isDataroom: boolean;
  dataroomId?: string | undefined;
  organizationSlug: string;
  space: "library" | "personal";
}

/** Folder download dialog state and the queued-export request. */
export function useFolderDownload({
  isDataroom,
  dataroomId,
  organizationSlug,
  space,
}: UseFolderDownloadOptions) {
  const { t, i18n } = useLingui();
  const translateMessage = msgTr(i18n);
  const [downloadTarget, setDownloadTarget] =
    useState<FolderDownloadTarget | null>(null);
  const [downloadStarting, setDownloadStarting] = useState(false);
  const downloads = useOptionalDownloads();

  const startFolderDownload = useCallback(
    async (opts: DownloadOptions) => {
      if (!downloadTarget) return;
      const endpoint =
        isDataroom && dataroomId
          ? getApiFolderDownloadUrl(
              organizationSlug,
              dataroomId,
              downloadTarget.id,
            )
          : `/api/internal/folders/${downloadTarget.id}/download${
              space === "personal" ? "?space=personal" : ""
            }`;
      setDownloadStarting(true);
      try {
        const res = await orgFetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emailOptIn: opts.emailOptIn,
          }),
        });
        if (!res.ok) {
          throw await toRequestError(res, t`Failed to download folder`);
        }
        const rawBody: unknown = await res.json().catch(() => null);
        const data = ((rawBody as { data?: unknown }).data ??
          rawBody) as Record<string, unknown> | null;
        const fileName =
          typeof data?.["fileName"] === "string" ? data["fileName"] : undefined;
        const jobId =
          typeof data?.["jobId"] === "string" ? data["jobId"] : undefined;
        setDownloadTarget(null);
        downloads?.openDock(jobId);
        await downloads?.refresh();
        toast.success(
          queuedExportMessage(queuedExportState(data), translateMessage),
          {
            description: fileName,
            action: jobId
              ? {
                  label: t`View`,
                  onClick: () => downloads?.openDock(jobId),
                }
              : undefined,
          },
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t`Failed to download folder`,
        );
      } finally {
        setDownloadStarting(false);
      }
    },
    [
      downloadTarget,
      isDataroom,
      dataroomId,
      organizationSlug,
      space,
      downloads,
      t,
      translateMessage,
    ],
  );

  const downloadTargetName = downloadTarget?.name;
  const downloadDialogTitle = downloadTarget
    ? t`Download "${downloadTargetName}"`
    : t`Download folder`;

  return {
    downloadTarget,
    setDownloadTarget,
    downloadStarting,
    startFolderDownload,
    downloadDialogTitle,
  };
}
