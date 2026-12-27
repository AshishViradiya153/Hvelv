"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { useComposedRefs } from "@hvelv/ui/lib/composeRefs";
import { cn } from "@hvelv/ui/lib/utils";

import {
  ScaffoldContainer,
  ScaffoldSection,
  ScaffoldSectionContent,
} from "@/components/layouts";
import {
  CsvViewerPreview,
  XlsxViewerPreview,
} from "@/components/preview/lazyViewers";
import { isDelimitedTextFile } from "@/features/documents";
import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import {
  useSheetLinkClicks,
  useSheetPageTracking,
} from "@/features/viewer/components/app/_hooks/useSheetViewer";
import { buildFullscreenAction } from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { ViewerSkeleton } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSkeleton";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { AskQuestionDialog } from "@/features/viewer/components/app/dialogs/AskQuestionDialog";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { useReady } from "@/features/viewer/components/app/hooks/data/useReady";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import {
  ScreenFencingOverlay,
  useFencedSurface,
} from "@/features/viewer/components/app/ScreenFencing";
import { useDelayedSkeleton } from "@/features/viewer/hooks/zoom/useDelayedSkeleton";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";

interface SheetViewerProps {
  fileUrl: string;
  contentType?: string | null | undefined;
  documentName?: string | undefined;
  guards?: boolean | undefined;
  linkId?: string | undefined;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  enableQA?: boolean | undefined;
  organizationId?: string | undefined;
  allowDownload?: boolean | undefined;
  isPreview?: boolean | undefined;
  versionNumber?: number | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
}

export function SheetViewer({
  fileUrl,
  contentType,
  documentName,
  guards = false,
  linkId,
  viewId,
  viewAssetToken,
  documentId,
  dataRoomId,
  enableQA = false,
  organizationId,
  allowDownload = false,
  isPreview = false,
  versionNumber = 1,
  domain,
  domainKey,
}: SheetViewerProps) {
  const isCsv = isDelimitedTextFile({
    contentType: contentType ?? null,
    fileName: documentName,
  });
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);
  const [sheetCount, setSheetCount] = useState(1);
  const [isAskOpen, setAskOpen] = useState(false);
  const { ready, onReady } = useReady(fileUrl);
  const showBootSkeleton = useDelayedSkeleton(!ready);
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
    enableQA,
    onAskQuestion: () => setAskOpen(true),
  });
  const { messages } = navbar;

  const fullscreenRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(fullscreenRef);
  const { isDownloading, handleDownload: sheetDownload } = useViewerDownload({
    linkId: linkId ?? "",
    viewId,
    viewAssetToken,
    documentId,
    allowDownload,
    isPreview,
  });

  const validSheetIndex = Math.min(
    Math.max(0, activeSheetIndex),
    Math.max(0, sheetCount - 1),
  );

  const { blur, blocked } = useScreenFencing(guards);

  const { updateActivity, isInactive, inactiveSince } = useSheetPageTracking({
    validSheetIndex,
    sheetCount,
    viewId,
    isPreview,
    documentId,
    linkId,
    dataRoomId,
    versionNumber,
    ready,
  });

  const viewerContainerRef = useSheetLinkClicks({
    validSheetIndex,
    linkId,
    isPreview,
    viewId,
    documentId,
    dataRoomId,
    versionNumber,
  });

  const { fenceRef, fenceEnabled } = useFencedSurface(!showBootSkeleton);
  const fenceSurfaceRef = useComposedRefs(viewerContainerRef, fenceRef);

  const handleActiveSheetChange = useCallback(
    (index: number | undefined, count: number) => {
      if (index !== undefined) setActiveSheetIndex(index);
      setSheetCount(Math.max(1, count));
    },
    [],
  );

  const onViewerDownload = allowDownload ? sheetDownload : undefined;

  const headerActions = useMemo(
    () => [
      buildFullscreenAction({
        isFullscreen,
        onToggle: () => {
          void toggleFullscreen();
        },
        messages,
      }),
    ],
    [isFullscreen, messages, toggleFullscreen],
  );

  useKeyboardShortcut(
    ["k"],
    () => {
      if (enableQA && dataRoomId && organizationId) {
        setAskOpen(true);
      }
    },
    { enabled: !isPreview },
  );

  const hasFileUrl = fileUrl.trim().length > 0;

  if (!hasFileUrl) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-inherit opacity-80">
            {messages.noSheetDataAvailable}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={fullscreenRef} className="flex h-full flex-col">
      <ViewerHeader navbar={navbar} actions={headerActions} />
      <div className={cn("flex min-h-0 flex-1 flex-col", "bg-background")}>
        <ScaffoldContainer
          size="full"
          className="flex min-h-0 flex-1 flex-col overflow-hidden px-2!"
        >
          <ScaffoldSection
            isFullWidth
            className="min-h-0 flex-1 overflow-hidden pt-0! pb-2!"
          >
            <ScaffoldSectionContent className="flex h-full min-h-0 flex-col">
              <div
                ref={fenceSurfaceRef}
                className={cn("relative min-h-0 flex-1 overflow-hidden", blur)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onPaste={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onCut={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
              >
                {showBootSkeleton ? (
                  <div className="absolute inset-0 z-10">
                    <ViewerSkeleton kind="sheet" />
                  </div>
                ) : null}
                {isCsv ? (
                  <CsvViewerPreview
                    src={fileUrl}
                    fileName={documentName}
                    className="h-full min-h-0"
                    onDownload={onViewerDownload}
                    isDownloading={isDownloading()}
                    skeleton={false}
                    onReady={onReady}
                  />
                ) : (
                  <XlsxViewerPreview
                    src={fileUrl}
                    fileName={documentName}
                    className="h-full min-h-0"
                    onActiveSheetChange={handleActiveSheetChange}
                    onDownload={onViewerDownload}
                    isDownloading={isDownloading()}
                    skeleton={false}
                    onReady={onReady}
                  />
                )}
                {fenceEnabled ? (
                  <ScreenFencingOverlay surfaceRef={fenceRef} />
                ) : null}
              </div>
            </ScaffoldSectionContent>
          </ScaffoldSection>
        </ScaffoldContainer>

        <ScreenFencingGuard blocked={blocked} />
        <AwayPoster
          isVisible={isInactive}
          inactivityThreshold={60000}
          inactiveSince={inactiveSince}
          onDismiss={updateActivity}
        />
        {enableQA && dataRoomId && organizationId ? (
          <AskQuestionDialog
            isOpen={isAskOpen}
            onClose={() => setAskOpen(false)}
            dataRoomId={dataRoomId}
            documentId={documentId}
          />
        ) : null}
      </div>
    </div>
  );
}
