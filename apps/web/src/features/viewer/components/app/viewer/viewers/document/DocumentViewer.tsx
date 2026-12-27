"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Trans, useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { ViewerChromeHost } from "@/features/viewer/components/app/chrome/nav/viewerChrome";
import {
  resolveViewerKind,
  type ViewerKind,
} from "@/features/viewer/components/app/chrome/nav/viewerKind";
import { ViewerErrorCard } from "@/features/viewer/components/app/chrome/shell/boot/ViewerErrorCard";
import { ViewerSessionProvider } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { ViewerSkeleton } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSkeleton";
import { DownloadOnlyViewer } from "@/features/viewer/components/app/chrome/shell/header/DownloadOnlyViewer";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { conversionReloadKey } from "@/features/viewer/components/app/hooks/data/useConversionPoll";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import {
  ScreenFencingOverlay,
  shouldShowScreenFencing,
  viewerOwnsFenceSurface,
} from "@/features/viewer/components/app/ScreenFencing";
import { preloadViewerChunk } from "@/features/viewer/components/app/shared/preloadViewerChunk";
import {
  hasViewContent,
  type DocumentViewPayload,
} from "@/features/viewer/components/app/shared/viewTypes";
import { ConvertingViewer } from "@/features/viewer/components/app/viewer/viewers/document/ConvertingViewer";
import { LinkViewer } from "@/features/viewer/components/app/viewer/viewers/document/LinkViewer";
import { PageOneWarm } from "@/features/viewer/components/app/viewer/viewers/pdf/PageOneWarm";
import { isDwgMimeType } from "@/lib/constants/fileTypes";

const AskQuestionDialog = dynamic(
  () =>
    import("@/features/viewer/components/app/dialogs/AskQuestionDialog").then(
      (mod) => ({
        default: mod.AskQuestionDialog,
      }),
    ),
  { ssr: false },
);

const viewerLoading = () => <ViewerSkeleton kind={null} />;

const AudioViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/audio/AudioViewer").then(
      (mod) => ({ default: mod.AudioViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const VideoViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/video/VideoViewer").then(
      (mod) => ({ default: mod.VideoViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const CadDocumentViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/document/CadDocumentViewer").then(
      (mod) => ({ default: mod.CadDocumentViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const NotionViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/document/NotionViewer").then(
      (mod) => ({ default: mod.NotionViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const ImageOuterZoomViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/image/ImageOuterZoomViewer").then(
      (mod) => ({ default: mod.ImageOuterZoomViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const PdfSingleZoomViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/pdf/PdfSingleZoomViewer").then(
      (mod) => ({ default: mod.PdfSingleZoomViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const PdfOuterZoomViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer").then(
      (mod) => ({ default: mod.PdfOuterZoomViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const PdfUrlFallbackViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/pdf/PdfUrlFallbackViewer").then(
      (mod) => ({ default: mod.PdfUrlFallbackViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);
const SheetViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/viewer/viewers/sheet/SheetViewer").then(
      (mod) => ({ default: mod.SheetViewer }),
    ),
  { ssr: false, loading: viewerLoading },
);

type ViewerDocumentPayload = NonNullable<
  import("@/lib/actions/linkData").LinkContext["link"]
>["document"];

interface DocumentViewerProps {
  linkId: string;
  documentId: string;
  viewPayload: DocumentViewPayload | null;
  allowDownload?: boolean | undefined;
  guards?: boolean | undefined;
  enableScreenFencing?: boolean | undefined;
  enableSearch?: boolean | undefined;
  pdfViewMode?:
    "single" | "scroll" | "scroll-outer-zoom" | "single-outer-zoom" | undefined;
  imageViewMode?: "default" | "single-outer-zoom" | undefined;
  viewOrientation?: "HORIZONTAL" | "VERTICAL" | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  enableQA?: boolean | undefined;
  viewerId?: string | null | undefined;
  isPreview?: boolean | undefined;
  previewToken?: string | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  enableAgreement?: boolean | undefined;
  agreementDocumentId?: string | null | undefined;
  organizationName?: string | null | undefined;
  viewerDocument?: ViewerDocumentPayload | null | undefined;
  customFields?:
    | Array<{
        type: string;
        identifier: string;
        label: string;
        placeholder?: string | undefined;
        required?: boolean | undefined;
        options?: string[] | undefined;
      }>
    | null
    | undefined;
}

export function DocumentViewer({
  linkId,
  documentId,
  viewPayload,
  allowDownload = false,
  guards = false,
  enableScreenFencing = false,
  enableSearch = false,
  pdfViewMode: propPdfViewMode,
  imageViewMode: propImageViewMode,
  viewOrientation: propViewOrientation,
  organizationId,
  dataRoomId,
  enableQA = false,
  viewerId,
  isPreview = false,
  previewToken,
  domain,
  domainKey,
  enableAgreement = false,
  agreementDocumentId = null,
  organizationName = null,
  viewerDocument = null,
  customFields,
}: DocumentViewerProps) {
  const { t } = useLingui();
  const [isAskOpen, setAskOpen] = React.useState(false);
  /** Hit-testable document surface; the Screen Fencing veil tracks input from here. */
  const surfaceRef = React.useRef<HTMLDivElement | null>(null);
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
    enableQA,
    onAskQuestion: () => setAskOpen(true),
    // Asking is an action; a preview has no viewer to attribute it to.
    includeAskQuestion: !isPreview,
  });

  const viewerKind = React.useMemo(
    () =>
      resolveViewerKind({
        document: viewerDocument ?? null,
        viewPayload: viewPayload
          ? {
              fileType: viewPayload.fileType,
              contentType: viewPayload.contentType,
              downloadOnly: viewPayload.downloadOnly,
            }
          : null,
      }),
    [viewerDocument, viewPayload],
  );

  React.useEffect(() => {
    if (viewerKind) preloadViewerChunk(viewerKind);
  }, [viewerKind]);

  const canRender = hasViewContent(viewPayload);

  // Content is ready: the conversion reload budget for this version is spent.
  const versionNumber = viewPayload?.versionNumber;
  React.useEffect(() => {
    if (!canRender) return;
    window.sessionStorage.removeItem(
      conversionReloadKey({ linkId, documentId, versionNumber }),
    );
  }, [canRender, linkId, documentId, versionNumber]);

  // The payload reports whether a servable PDF backs this version (native S3
  // PDFs, or docs/slides with a stored conversion) - never guess from the file type.
  const searchEnabled = enableSearch && (viewPayload?.searchablePdf ?? false);

  // The session keeps the effective value even when the child mounts the veil,
  // so fullscreen stays blocked.
  const showScreenFencing = shouldShowScreenFencing({
    enableScreenFencing,
    hasContent: canRender,
    downloadOnly: viewPayload?.downloadOnly,
    fileType:
      viewPayload?.fileType ??
      viewerDocument?.type?.trim().toLowerCase() ??
      null,
  });

  const content = renderViewerContent({
    canRender,
    viewerKind,
    viewPayload,
    viewerDocument,
    linkId,
    documentId,
    allowDownload,
    guards,
    enableSearch: searchEnabled,
    propPdfViewMode,
    propImageViewMode,
    propViewOrientation,
    organizationId,
    dataRoomId,
    enableQA,
    viewerId,
    isPreview,
    previewToken,
    domain,
    domainKey,
    enableAgreement,
    agreementDocumentId,
    organizationName,
    customFields,
    t,
  });

  const viewerSession = React.useMemo(
    () => ({
      linkId,
      documentId,
      dataRoomId,
      organizationId,
      viewId: viewPayload?.viewId,
      viewAssetToken: viewPayload?.viewAssetToken,
      viewerId: viewerId || viewPayload?.viewerId,
      viewerEmail: viewPayload?.viewerEmail,
      previewToken,
      isPreview,
      allowDownload,
      enableSearch: searchEnabled,
      enableQA,
      enableScreenFencing: showScreenFencing,
    }),
    [
      linkId,
      documentId,
      dataRoomId,
      organizationId,
      viewPayload?.viewId,
      viewPayload?.viewAssetToken,
      viewPayload?.viewerId,
      viewPayload?.viewerEmail,
      viewerId,
      previewToken,
      isPreview,
      allowDownload,
      searchEnabled,
      enableQA,
      showScreenFencing,
    ],
  );

  return (
    <ViewerSessionProvider value={viewerSession}>
      <PageOneWarm
        pages={viewPayload?.pages}
        file={viewPayload?.file}
        fileType={viewPayload?.fileType}
      />
      <ViewerChromeHost
        className="h-svh overflow-hidden"
        renderHeader={(slot) => (
          <div className="border-b border-black/10 dark:border-white/10">
            <ViewerHeader
              host
              navbar={navbar}
              actions={slot?.actions}
              badge={slot?.badge}
              mobileMenuButton={slot?.mobileMenuButton}
              className="border-0 bg-transparent"
            />
          </div>
        )}
      >
        {/* `isolate` keeps the veil's z-index inside the document surface,
            so the toolbar above it never dims. */}
        <div
          ref={surfaceRef}
          className="relative isolate min-h-0 flex-1 overflow-hidden"
        >
          <div
            className={cn(
              "h-full min-h-0",
              canRender && "animate-in fade-in-0 duration-150",
            )}
          >
            {content}
          </div>
          {showScreenFencing && !viewerOwnsFenceSurface(viewerKind) ? (
            <ScreenFencingOverlay surfaceRef={surfaceRef} />
          ) : null}
        </div>

        {enableQA && dataRoomId && organizationId && (
          <AskQuestionDialog
            isOpen={isAskOpen}
            onClose={() => setAskOpen(false)}
            dataRoomId={dataRoomId}
            documentId={documentId}
          />
        )}
      </ViewerChromeHost>
    </ViewerSessionProvider>
  );
}

function renderViewerContent({
  canRender,
  viewerKind,
  viewPayload,
  viewerDocument,
  linkId,
  documentId,
  allowDownload,
  guards,
  enableSearch,
  propPdfViewMode,
  propImageViewMode,
  propViewOrientation,
  organizationId,
  dataRoomId,
  enableQA,
  viewerId,
  isPreview,
  previewToken,
  domain,
  domainKey,
  enableAgreement,
  agreementDocumentId,
  organizationName,
  customFields,
  t,
}: {
  canRender: boolean;
  viewerKind: ViewerKind | null;
  viewPayload: DocumentViewerProps["viewPayload"];
  viewerDocument: ViewerDocumentPayload | null;
  linkId: string;
  documentId: string;
  allowDownload: boolean;
  guards: boolean;
  enableSearch: boolean;
  propPdfViewMode?: DocumentViewerProps["pdfViewMode"] | undefined;
  propImageViewMode?: DocumentViewerProps["imageViewMode"] | undefined;
  propViewOrientation?: DocumentViewerProps["viewOrientation"] | undefined;
  organizationId?: string | undefined;
  organizationName?: string | null | undefined;
  dataRoomId?: string | undefined;
  enableQA: boolean;
  viewerId?: string | null | undefined;
  isPreview: boolean;
  previewToken?: string | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  enableAgreement: boolean;
  agreementDocumentId: string | null;
  customFields: DocumentViewerProps["customFields"];
  t: ReturnType<typeof useLingui>["t"];
}): React.ReactNode {
  if (!canRender) {
    const conversionStatus = viewPayload?.processingStatus;

    // A page-convertible document with no pages yet is still being converted;
    // anything else without content is a dead end worth surfacing.
    if (conversionStatus) {
      return (
        <ConvertingViewer
          linkId={linkId}
          documentId={documentId}
          versionNumber={viewPayload.versionNumber}
          status={conversionStatus}
        />
      );
    }

    if (viewPayload) {
      return <ViewerErrorCard />;
    }

    return <ViewerSkeleton kind={viewerKind} />;
  }

  const fileType = viewPayload?.fileType;
  const resolvedFileType =
    fileType ?? viewerDocument?.type?.trim().toLowerCase() ?? undefined;

  const isCad = resolvedFileType === "cad";

  const resolvedViewOrientation =
    propViewOrientation ??
    viewPayload?.viewOrientation ??
    viewerDocument?.viewOrientation;

  const rawPdfViewMode =
    propPdfViewMode ??
    (resolvedViewOrientation
      ? resolvedViewOrientation === "HORIZONTAL"
        ? "scroll-outer-zoom"
        : "single-outer-zoom"
      : "scroll-outer-zoom");
  const pdfViewMode =
    rawPdfViewMode === "scroll"
      ? "scroll-outer-zoom"
      : rawPdfViewMode === "single"
        ? "single-outer-zoom"
        : rawPdfViewMode;

  const imageViewMode = propImageViewMode ?? "single-outer-zoom";

  if (viewPayload?.downloadOnly) {
    return (
      <DownloadOnlyViewer
        linkId={linkId}
        viewId={viewPayload.viewId}
        viewAssetToken={viewPayload.viewAssetToken}
        documentId={documentId}
        documentName={viewPayload.documentName ?? viewerDocument?.name}
        allowDownload={!isPreview && allowDownload}
        isPreview={isPreview}
        guards={guards}
      />
    );
  }

  if (
    viewPayload &&
    fileType === "notion" &&
    Boolean(viewPayload.externalUri?.trim())
  ) {
    return (
      <NotionViewer
        linkId={linkId}
        documentId={documentId}
        viewId={viewPayload.viewId}
        viewAssetToken={viewPayload.viewAssetToken}
        previewToken={previewToken}
        organizationId={organizationId}
        dataRoomId={dataRoomId}
        enableQA={enableQA}
        versionNumber={viewPayload.versionNumber}
        isPreview={isPreview}
        guards={guards}
        domain={domain}
        domainKey={domainKey}
      />
    );
  }

  const linkExternalUri = viewPayload?.externalUri?.trim() || null;
  if (viewPayload && fileType === "link" && linkExternalUri) {
    return (
      <LinkViewer
        linkId={linkId}
        documentId={documentId}
        externalUri={linkExternalUri}
        documentName={viewPayload.documentName ?? viewerDocument?.name}
        viewId={viewPayload.viewId}
        versionNumber={viewPayload.versionNumber}
        isPreview={isPreview}
        dataRoomId={dataRoomId}
        domain={domain}
        domainKey={domainKey}
        organizationName={organizationName}
      />
    );
  }

  const isImageRoute = Boolean(
    viewPayload && fileType === "image" && viewPayload.file,
  );

  const cadContentType = (
    viewPayload?.contentType ??
    viewerDocument?.contentType ??
    ""
  )
    .toLowerCase()
    .trim();

  if (isCad) {
    if (isDwgMimeType(cadContentType || null)) {
      return (
        <DownloadOnlyViewer
          linkId={linkId}
          viewId={viewPayload?.viewId}
          viewAssetToken={viewPayload?.viewAssetToken}
          documentId={documentId}
          documentName={viewPayload?.documentName ?? viewerDocument?.name}
          allowDownload={!isPreview && allowDownload}
          isPreview={isPreview}
          guards={guards}
        />
      );
    }

    return (
      <CadDocumentViewer
        fileUrl={viewPayload?.file ?? ""}
        linkId={linkId}
        documentId={documentId}
        viewId={viewPayload?.viewId}
        viewAssetToken={viewPayload?.viewAssetToken}
        organizationId={organizationId}
        dataRoomId={dataRoomId}
        enableQA={enableQA}
        allowDownload={!isPreview && allowDownload}
        guards={guards}
        isPreview={isPreview}
        domain={domain}
        domainKey={domainKey}
        versionNumber={viewPayload?.versionNumber}
      />
    );
  }

  if (isImageRoute && imageViewMode === "single-outer-zoom") {
    return (
      <ImageOuterZoomViewer
        file={viewPayload?.file ?? ""}
        linkId={linkId}
        allowDownload={!isPreview && allowDownload}
        guards={guards}
        documentId={documentId}
        viewId={viewPayload?.viewId}
        viewAssetToken={viewPayload?.viewAssetToken}
        organizationId={organizationId}
        dataRoomId={dataRoomId}
        enableQA={enableQA}
        versionNumber={viewPayload?.versionNumber}
        isPreview={isPreview}
        domain={domain}
        domainKey={domainKey}
      />
    );
  }

  const isPdf = fileType === "pdf";

  if (isPdf) {
    const pages = viewPayload?.pages ?? [];

    if (pdfViewMode === "single-outer-zoom" && pages.length > 0) {
      return (
        <PdfSingleZoomViewer
          pages={pages}
          totalPages={viewPayload?.totalPages}
          allowDownload={!isPreview && allowDownload}
          guards={guards}
          enableSearch={enableSearch}
          linkId={linkId}
          documentId={documentId}
          viewId={viewPayload?.viewId}
          assetToken={viewPayload?.viewAssetToken}
          previewToken={previewToken}
          dataRoomId={dataRoomId}
          domain={domain}
          domainKey={domainKey}
          versionNumber={viewPayload?.versionNumber}
          customFields={customFields}
        />
      );
    }

    if (pdfViewMode === "scroll-outer-zoom" && pages.length > 0) {
      return (
        <PdfOuterZoomViewer
          pages={pages}
          totalPages={viewPayload?.totalPages}
          allowDownload={!isPreview && allowDownload}
          guards={guards}
          enableSearch={enableSearch}
          linkId={linkId}
          documentId={documentId}
          viewId={viewPayload?.viewId}
          assetToken={viewPayload?.viewAssetToken}
          previewToken={previewToken}
          dataRoomId={dataRoomId}
          versionNumber={viewPayload?.versionNumber}
          domain={domain}
          domainKey={domainKey}
          customFields={customFields}
          enableAgreement={enableAgreement}
          agreementDocumentId={agreementDocumentId}
        />
      );
    }

    if (viewPayload && !viewPayload.pages?.length && viewPayload.file) {
      return (
        <PdfUrlFallbackViewer
          file={viewPayload.file}
          linkId={linkId}
          documentId={documentId}
          totalPagesHint={viewPayload.totalPages}
          allowDownload={!isPreview && allowDownload}
          guards={guards}
          viewId={viewPayload.viewId}
          viewAssetToken={viewPayload.viewAssetToken}
          viewerId={viewerId || viewPayload.viewerId}
          dataRoomId={dataRoomId}
          versionNumber={viewPayload.versionNumber}
          domain={domain}
          domainKey={domainKey}
        />
      );
    }
  }

  if (viewPayload?.file && (fileType === "video" || fileType === "audio")) {
    const MediaViewer = fileType === "video" ? VideoViewer : AudioViewer;
    return (
      <MediaViewer
        file={viewPayload.file}
        linkId={linkId}
        documentId={documentId}
        viewId={viewPayload.viewId}
        viewAssetToken={viewPayload.viewAssetToken}
        viewerId={viewerId || viewPayload.viewerId}
        organizationId={organizationId}
        dataRoomId={dataRoomId}
        enableQA={enableQA}
        versionNumber={viewPayload.versionNumber}
        allowDownload={!isPreview && allowDownload}
        guards={guards}
        isPreview={isPreview}
        pauseWhenMuted={viewPayload.pauseWhenMuted}
        disablePlaybackSpeedChange={viewPayload.disablePlaybackSpeedChange}
        disableFastForward={viewPayload.disableFastForward}
        domain={domain}
        domainKey={domainKey}
      />
    );
  }

  if (
    viewPayload &&
    fileType === "sheet" &&
    Boolean(viewPayload.file?.trim())
  ) {
    return (
      <SheetViewer
        fileUrl={viewPayload.file ?? ""}
        contentType={
          viewPayload.contentType ?? viewerDocument?.contentType ?? null
        }
        documentName={viewPayload.documentName ?? viewerDocument?.name}
        guards={guards}
        linkId={linkId}
        documentId={documentId}
        viewId={viewPayload.viewId}
        viewAssetToken={viewPayload.viewAssetToken}
        organizationId={organizationId}
        dataRoomId={dataRoomId}
        enableQA={enableQA}
        allowDownload={!isPreview && allowDownload}
        isPreview={isPreview}
        versionNumber={viewPayload.versionNumber}
        domain={domain}
        domainKey={domainKey}
      />
    );
  }

  const fileTypeLabel = fileType || t`unknown`;

  return (
    <div className="flex h-full items-center justify-center">
      <div className="text-center">
        <p className="text-inherit opacity-80">
          <Trans>Document Viewer</Trans>
        </p>
        <p className="mt-2 text-sm text-inherit opacity-60">
          {t`File type: ${fileTypeLabel}`}
        </p>
        <p className="mt-1 text-xs text-inherit opacity-60">
          <Trans>No file data available</Trans>
        </p>
      </div>
    </div>
  );
}
