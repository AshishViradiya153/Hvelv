"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { Download, FileSpreadsheet } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { Separator } from "@hvelv/ui/components/separator";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";

import { useDocCapGate } from "@/features/billing";
import { LazyUploadSplitButton } from "@/features/content/components/upload/LazyUploadSplitButton";
import {
  GenerateIndexDialog,
  RoomCreateActions,
  useOptionalRoomReadOnly,
} from "@/features/datarooms";
import {
  DownloadOptionsDialog,
  useOptionalDownloads,
  type DownloadOptions,
} from "@/features/viewer";
import { toRequestError } from "@/lib/api/clientErrors";
import type { ContentCtx, ContentFilter } from "@/lib/constants/content";
import { orgFetch } from "@/lib/fetcher";
import {
  queuedExportMessage,
  queuedExportState,
} from "@/lib/utils/misc/exportQueueState";
import { apiRoomBulkDownloadUrl } from "@/lib/utils/routes/apiRoutes";

import { useContentEmpty } from "./ContentEmptyProvider";

type RoomCtx = Extract<ContentCtx, { type: "dataroom" }>;

interface ContentActionsProps {
  context: RoomCtx;
  activeFilter?: ContentFilter | undefined;
  enabled?: boolean | undefined;
}

export function ContentActions({
  context,
  activeFilter = "organization",
  enabled = true,
}: ContentActionsProps) {
  const { t, i18n } = useLingui();
  const isMobile = useIsMobile();
  const readOnly = useOptionalRoomReadOnly();
  const contentEmpty = useContentEmpty();
  const inTrash = activeFilter === "deleted";
  const downloads = useOptionalDownloads();
  const [isDownloading, setIsDownloading] = useState(false);
  const [isIndexOpen, setIndexOpen] = useState(false);
  const [isDownloadOpen, setDownloadOpen] = useState(false);

  const docCap = useDocCapGate({
    organizationSlug: context.organizationSlug,
    dataRoomId: context.dataroomId,
    enabled: Boolean(context.organizationSlug) && !readOnly,
  });

  const openIndexDialog = useCallback(() => {
    setIndexOpen(true);
  }, []);

  const openDownloadDialog = useCallback(() => {
    setDownloadOpen(true);
  }, []);

  useKeyboardShortcut("x", openIndexDialog, {
    priority: 1,
    enabled: enabled && !contentEmpty,
  });

  useKeyboardShortcut("d", openDownloadDialog, {
    priority: 1,
    enabled: enabled && !contentEmpty && !isDownloading,
  });

  const runBulkDownload = useCallback(
    async (opts: DownloadOptions) => {
      setIsDownloading(true);
      try {
        const response = await orgFetch(
          apiRoomBulkDownloadUrl(context.organizationSlug, context.dataroomId),
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              emailOptIn: opts.emailOptIn,
            }),
          },
        );
        if (!response.ok) {
          throw await toRequestError(response, t`Failed to download dataroom`);
        }
        const rawBody: unknown = await response.json().catch(() => null);
        const result = ((rawBody as { data?: unknown }).data ?? rawBody) as {
          fileName?: unknown;
          jobId?: unknown;
          reused?: unknown;
          status?: unknown;
        } | null;
        const fileName =
          typeof result?.fileName === "string" ? result.fileName : undefined;
        const jobId =
          typeof result?.jobId === "string" ? result.jobId : undefined;
        setDownloadOpen(false);
        downloads?.openDock(jobId);
        await downloads?.refresh();
        toast.success(
          queuedExportMessage(queuedExportState(result), msgTr(i18n)),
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
        const errorMessage =
          error instanceof Error
            ? error.message
            : t`Failed to download dataroom`;
        toast.error(errorMessage);
      } finally {
        setIsDownloading(false);
      }
    },
    [context.dataroomId, context.organizationSlug, downloads, i18n, t],
  );

  const startBulkDownload = useCallback(
    (opts: DownloadOptions) => void runBulkDownload(opts),
    [runBulkDownload],
  );

  if (contentEmpty) return null;

  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          icon={<FileSpreadsheet className="h-4 w-4" />}
          tooltip={t`Generate index`}
          aria-label={t`Generate index`}
          shortcut={
            <KbdGroup>
              <Kbd>X</Kbd>
            </KbdGroup>
          }
          disabled={!enabled}
          onClick={openIndexDialog}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          icon={<Download className="h-4 w-4" />}
          tooltip={t`Download Zip`}
          aria-label={t`Download Zip`}
          shortcut={
            <KbdGroup>
              <Kbd>D</Kbd>
            </KbdGroup>
          }
          onClick={openDownloadDialog}
          loading={isDownloading}
          disabled={!enabled || isDownloading}
        />
        {enabled && !readOnly && !inTrash ? (
          <>
            <Separator orientation="vertical" className="h-6!" />
            <RoomCreateActions
              organizationSlug={context.organizationSlug}
              dataRoomId={context.dataroomId}
            />
            <LazyUploadSplitButton
              variant="default"
              size={isMobile ? "icon" : "sm"}
              showShortcut={!isMobile}
              showText={!isMobile}
              guard={docCap.guard}
              dataReady={docCap.dataReady}
              atCapacity={docCap.atCapacity}
              LimitDialog={docCap.LimitDialog}
              organizationSlug={context.organizationSlug}
              dataRoomId={context.dataroomId}
            />
          </>
        ) : null}
      </div>
      <GenerateIndexDialog
        isOpen={isIndexOpen}
        onOpenChange={setIndexOpen}
        organizationSlug={context.organizationSlug}
        dataroomId={context.dataroomId}
      />
      <DownloadOptionsDialog
        isOpen={isDownloadOpen}
        onOpenChange={setDownloadOpen}
        title={t`Download Zip`}
        starting={isDownloading}
        onStart={startBulkDownload}
      />
    </>
  );
}
