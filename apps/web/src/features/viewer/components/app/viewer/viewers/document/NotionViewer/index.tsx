"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";

import { ArrowLeft } from "@hvelv/ui/components/icons";
import { useComposedRefs } from "@hvelv/ui/lib/composeRefs";
import { cn } from "@hvelv/ui/lib/utils";

import { buildFullscreenAction } from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { ViewerFileLoadError } from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";
import { ViewerSkeleton } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSkeleton";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { AskQuestionDialog } from "@/features/viewer/components/app/dialogs/AskQuestionDialog";
import {
  ScreenFencingOverlay,
  useFencedSurface,
} from "@/features/viewer/components/app/ScreenFencing";

import { useNotionViewer } from "./useNotionViewer";

const NotionRendererContent = dynamic(
  () =>
    import("../NotionRendererContent").then((m) => ({
      default: m.NotionRendererContent,
    })),
  { loading: () => <ViewerSkeleton kind="notion" />, ssr: false },
);

export interface NotionViewerProps {
  linkId: string;
  documentId: string;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  previewToken?: string | undefined;
  viewerId?: string | null | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  enableQA?: boolean | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  guards?: boolean | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
}

export function NotionViewer({
  linkId,
  documentId,
  viewId,
  viewAssetToken,
  previewToken,
  viewerId,
  organizationId,
  dataRoomId,
  enableQA = false,
  versionNumber,
  isPreview = false,
  guards = false,
  domain,
  domainKey,
}: NotionViewerProps) {
  const {
    subPageId,
    setSubPageId,
    isDarkMode,
    handleBackNavigation,
    handleExternalLinkClick,
    isFullscreen,
    toggleFullscreen,
    setContainerNode,
    fullscreenRef,
    navbar,
    blur,
    blocked,
    error,
    recordMap,
    isLoadingMainPage,
    isLoadingSubPage,
    canFetchNotion,
    isInactive,
    inactiveSince,
    updateActivity,
    isAskOpen,
    setAskOpen,
  } = useNotionViewer({
    linkId,
    documentId,
    viewId,
    viewAssetToken,
    previewToken,
    viewerId,
    organizationId,
    dataRoomId,
    enableQA,
    versionNumber,
    isPreview,
    guards,
    domain,
    domainKey,
  });

  const { messages } = navbar;

  const { fenceRef, fenceEnabled } = useFencedSurface(!error && !!recordMap);
  const fenceSurfaceRef = useComposedRefs(setContainerNode, fenceRef);

  const headerActions = useMemo(() => {
    const actions = [];

    if (subPageId) {
      actions.push({
        label: messages.back,
        icon: <ArrowLeft className="h-4 w-4" />,
        onClick: handleBackNavigation,
        variant: "secondary" as const,
        tooltip: messages.goBackToMainPage,
      });
    }

    actions.push(
      buildFullscreenAction({
        isFullscreen,
        onToggle: () => {
          void toggleFullscreen();
        },
        messages,
      }),
    );

    return actions;
  }, [
    subPageId,
    isFullscreen,
    messages,
    handleBackNavigation,
    toggleFullscreen,
  ]);

  return (
    <div ref={fullscreenRef} className="flex h-full flex-col">
      <ViewerHeader navbar={navbar} actions={headerActions} />
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={fenceSurfaceRef}
          className={cn(
            "absolute inset-0 overflow-auto",
            isDarkMode ? "bg-foreground" : "bg-background",
          )}
        >
          {!recordMap && (error || !canFetchNotion) && (
            <div className="flex h-full items-center justify-center">
              <div className="max-w-[560px] px-3">
                <ViewerFileLoadError
                  title={messages.notionPageCouldntLoad}
                  description={
                    error instanceof Error && error.message
                      ? error.message
                      : messages.loadContentDescription
                  }
                  showRetry={Boolean(error)}
                />
              </div>
            </div>
          )}

          {!error &&
            canFetchNotion &&
            !recordMap &&
            (isLoadingMainPage || isLoadingSubPage) && (
              <ViewerSkeleton kind="notion" />
            )}

          {recordMap ? (
            <NotionRendererContent
              recordMap={recordMap}
              isDarkMode={isDarkMode}
              blurClassName={blur}
              onSubPageNavigate={setSubPageId}
              onExternalLinkClick={handleExternalLinkClick}
            />
          ) : null}
        </div>
        {fenceEnabled ? <ScreenFencingOverlay surfaceRef={fenceRef} /> : null}
      </div>
      <AwayPoster
        isVisible={isInactive}
        inactivityThreshold={60000}
        inactiveSince={inactiveSince}
        onDismiss={updateActivity}
      />
      <ScreenFencingGuard blocked={blocked} />
      {enableQA && dataRoomId && organizationId && (
        <AskQuestionDialog
          isOpen={isAskOpen}
          onClose={() => setAskOpen(false)}
          dataRoomId={dataRoomId}
          documentId={documentId}
        />
      )}
    </div>
  );
}
