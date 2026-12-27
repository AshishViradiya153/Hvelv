"use client";

import * as React from "react";

import { Spinner } from "@hvelv/ui/components/spinner";
import { cn } from "@hvelv/ui/lib/utils";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import {
  buildDownloadAction,
  buildFullscreenAction,
} from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { AskQuestionDialog } from "@/features/viewer/components/app/dialogs/AskQuestionDialog";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { CadDxfCanvas } from "@/features/viewer/components/app/viewer/viewers/document/CadDxfCanvas";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";
import { usePageViewTracking } from "@/lib/tracking/usePageViewTracking";

interface CadDocumentViewerProps {
  fileUrl: string;
  linkId: string;
  documentId: string;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  enableQA?: boolean | undefined;
  allowDownload?: boolean | undefined;
  guards?: boolean | undefined;
  isPreview?: boolean | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  versionNumber?: number | null | undefined;
}

export function CadDocumentViewer({
  fileUrl,
  linkId,
  documentId,
  viewId,
  viewAssetToken,
  organizationId,
  dataRoomId,
  enableQA = false,
  allowDownload = false,
  guards = false,
  isPreview = false,
  domain,
  domainKey,
  versionNumber,
}: CadDocumentViewerProps) {
  const fullscreenRef = React.useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(fullscreenRef);
  const [isAskOpen, setAskOpen] = React.useState(false);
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
  const { handleDownload, isDownloading } = useViewerDownload({
    linkId,
    viewId,
    viewAssetToken,
    documentId,
    allowDownload,
    isPreview,
  });

  const { updateActivity, isInactive, inactiveSince } = usePageViewTracking(
    {
      linkId,
      documentId,
      viewId,
      dataRoomId,
      versionNumber,
      isPreview,
      enabled: Boolean(fileUrl),
    },
    1,
    1,
  );

  const headerActions = React.useMemo(() => {
    const actions = [
      buildFullscreenAction({
        isFullscreen,
        onToggle: () => {
          void toggleFullscreen();
        },
        messages,
      }),
    ];

    if (allowDownload && viewId) {
      actions.push(
        buildDownloadAction({
          onClick: handleDownload,
          tooltip: messages.download,
          messages,
          disabled: isDownloading(),
        }),
      );
    }

    return actions;
  }, [
    isFullscreen,
    allowDownload,
    viewId,
    isDownloading,
    handleDownload,
    messages,
    toggleFullscreen,
  ]);

  const { blocked } = useScreenFencing(guards, { trackFocus: false });

  return (
    <div
      ref={fullscreenRef}
      className={cn(
        "relative flex h-full max-h-full min-h-0 w-full flex-col overflow-hidden",
        "bg-background",
      )}
    >
      <ScreenFencingGuard blocked={blocked} />
      <AwayPoster
        isVisible={isInactive}
        inactivityThreshold={60000}
        inactiveSince={inactiveSince}
        onDismiss={updateActivity}
      />
      <ViewerHeader navbar={navbar} actions={headerActions} />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {fileUrl ? (
          <CadDxfCanvas fileUrl={fileUrl} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-8">
            <div className="flex flex-col items-center gap-3">
              <Spinner className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {messages.loadingDrawing}
              </p>
            </div>
          </div>
        )}
      </div>
      {enableQA && dataRoomId && organizationId ? (
        <AskQuestionDialog
          isOpen={isAskOpen}
          onClose={() => setAskOpen(false)}
          dataRoomId={dataRoomId}
          documentId={documentId}
        />
      ) : null}
    </div>
  );
}
