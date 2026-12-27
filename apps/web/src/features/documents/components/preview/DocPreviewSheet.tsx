"use client";

import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { ScrollText } from "@hvelv/ui/components/scrollText";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import {
  docPreviewUrl,
  type PreviewKind,
} from "@/features/documents/shared/delivery/documentPreview.ts";
import { runOrgDocDownloadWithToast } from "@/features/documents/shared/delivery/downloadOrgDocument.ts";

function PreviewLoadingSkeleton() {
  const { t } = useLingui();
  return (
    <div
      className="bg-background flex h-full min-h-0 flex-col overflow-hidden"
      aria-busy
      aria-label={t`Loading preview`}
    >
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
        <Skeleton className="h-4 w-44 max-w-[40%]" />
        <Skeleton className="size-8 rounded-md" />
      </div>
      <div className="min-h-0 flex-1 p-4">
        <Skeleton className="h-full min-h-[240px] w-full rounded-md" />
      </div>
    </div>
  );
}

// One dynamic component per kind at module scope so Next.js can match async chunks; only the selected kind loads.
const CsvViewerPreview = dynamic(
  () =>
    import("@hvelv/ui/csvViewer").then((mod) => ({
      default: mod.CsvViewerPreview,
    })),
  { loading: PreviewLoadingSkeleton },
);

const XlsxViewerPreview = dynamic(
  () =>
    import("@/components/preview/lazyViewers").then((mod) => ({
      default: mod.XlsxViewerPreview,
    })),
  { loading: PreviewLoadingSkeleton },
);

const ImageViewerPreview = dynamic(
  () =>
    import("@hvelv/ui/imageViewer").then((mod) => ({
      default: mod.ImageViewerPreview,
    })),
  { loading: PreviewLoadingSkeleton },
);

const AudioViewerPreview = dynamic(
  () =>
    import("@hvelv/ui/mediaViewer").then((mod) => ({
      default: mod.AudioViewerPreview,
    })),
  { loading: PreviewLoadingSkeleton },
);

const VideoViewerPreview = dynamic(
  () =>
    import("@hvelv/ui/mediaViewer").then((mod) => ({
      default: mod.VideoViewerPreview,
    })),
  { loading: PreviewLoadingSkeleton },
);

const PDFViewerPreview = dynamic(
  () =>
    import("@hvelv/ui/pdfViewer").then((mod) => ({ default: mod.PDFViewer })),
  { loading: PreviewLoadingSkeleton },
);

const SHEET_CLASS = "gap-0 p-0";
const WIDTH_KEY = "doc-preview-sheet-width";
const DEFAULT_WIDTH = 1200;
const MIN_WIDTH = 420;

interface DocPreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  documentId: string;
  documentName: string;
  kind: PreviewKind;
  dataroomId?: string | undefined;
  trashed?: boolean | undefined;
  space?: "personal" | undefined;
}

export function DocPreviewSheet({
  open,
  onOpenChange,
  organizationSlug,
  documentId,
  documentName,
  kind,
  dataroomId,
  trashed = false,
  space,
}: DocPreviewSheetProps) {
  const { t } = useLingui();
  const usesBuiltInToolbar =
    kind === "sheet" ||
    kind === "csv" ||
    kind === "image" ||
    kind === "audio" ||
    kind === "video";
  const previewUrl = open
    ? docPreviewUrl(documentId, dataroomId, trashed)
    : null;
  const viewerDownload = trashed ? undefined : handleDocumentDownload;

  function handleDocumentDownload() {
    runOrgDocDownloadWithToast(
      {
        organizationSlug,
        documentId,
        documentName,
        dataroomId,
        space,
      },
      {
        loading: t`Preparing download...`,
        success: t`File downloaded successfully`,
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to download document`,
      },
    );
  }

  const previewDescription =
    kind === "sheet"
      ? t`Spreadsheet document preview`
      : kind === "csv"
        ? t`CSV document preview`
        : kind === "image"
          ? t`Image document preview`
          : kind === "audio"
            ? t`Audio document preview`
            : kind === "video"
              ? t`Video document preview`
              : t`PDF document preview`;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <ResizableSheetContent
        side="right"
        storageKey={WIDTH_KEY}
        defaultWidth={DEFAULT_WIDTH}
        minWidth={MIN_WIDTH}
        resizeLabel={t`Resize preview panel`}
        showCloseButton={!usesBuiltInToolbar}
        className={SHEET_CLASS}
      >
        <SheetHeader
          className={usesBuiltInToolbar ? "sr-only" : "border-b px-4 py-3"}
        >
          <SheetTitle>
            {usesBuiltInToolbar ? (
              documentName
            ) : (
              <span className="block pr-8">
                <ScrollText>{documentName}</ScrollText>
              </span>
            )}
          </SheetTitle>
          <SheetDescription
            className={usesBuiltInToolbar ? undefined : "sr-only"}
          >
            {previewDescription}
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {previewUrl ? (
            kind === "sheet" ? (
              <XlsxViewerPreview
                src={previewUrl}
                fileName={documentName}
                className="h-full min-h-0 flex-1"
                onClose={() => onOpenChange(false)}
                onDownload={viewerDownload}
              />
            ) : kind === "csv" ? (
              <CsvViewerPreview
                src={previewUrl}
                fileName={documentName}
                className="h-full min-h-0 flex-1"
                onClose={() => onOpenChange(false)}
                onDownload={viewerDownload}
              />
            ) : kind === "image" ? (
              <ImageViewerPreview
                src={previewUrl}
                fileName={documentName}
                className="h-full min-h-0 flex-1"
                onClose={() => onOpenChange(false)}
                onDownload={viewerDownload}
              />
            ) : kind === "audio" ? (
              <AudioViewerPreview
                src={previewUrl}
                fileName={documentName}
                className="h-full min-h-0 flex-1"
                onClose={() => onOpenChange(false)}
                onDownload={viewerDownload}
              />
            ) : kind === "video" ? (
              <VideoViewerPreview
                src={previewUrl}
                fileName={documentName}
                className="h-full min-h-0 flex-1"
                onClose={() => onOpenChange(false)}
                onDownload={viewerDownload}
              />
            ) : (
              <PDFViewerPreview
                file={previewUrl}
                className="h-full min-h-0 flex-1"
                downloadFileName={documentName}
                showDownload={!trashed}
                showUpload={false}
                defaultZoom={0.9}
              />
            )
          ) : null}
        </div>
      </ResizableSheetContent>
    </Sheet>
  );
}
