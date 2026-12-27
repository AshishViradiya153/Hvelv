"use client";

import { useCallback, useState } from "react";

import { cn } from "@hvelv/ui/lib/utils";

import { NavigationButtons } from "@/features/viewer/components/app/chrome/nav/NavigationButtons";
import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { ViewerFileLoadError } from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";
import { ViewerSkeleton } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSkeleton";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { ViewerHeaderBadges } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeaderBadges";

import { PdfDocumentCanvas } from "./PdfDocumentCanvas";
import { PdfPasswordDialog } from "./PdfPasswordDialog";
import {
  isPasswordRelatedLoadError,
  usePdfUrlFallbackViewer,
} from "./usePdfUrlFallbackViewer";

export interface PdfUrlFallbackViewerProps {
  file: string;
  linkId: string;
  documentId: string;
  totalPagesHint?: number | null | undefined;
  allowDownload?: boolean | undefined;
  guards?: boolean | undefined;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  viewerId?: string | null | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
}

export function PdfUrlFallbackViewer({
  file,
  linkId,
  documentId,
  totalPagesHint,
  allowDownload = false,
  guards = false,
  viewId,
  viewAssetToken,
  viewerId,
  organizationId,
  dataRoomId,
  versionNumber,
  isPreview = false,
  domain,
  domainKey,
}: PdfUrlFallbackViewerProps) {
  const {
    navbar,
    messages,
    isLargeScreen,
    fullscreenRef,
    isFullscreen,
    containerRef,
    blur,
    blocked,
    Document,
    Page,
    isComponentsLoaded,
    documentOptions,
    handlePassword,
    passwordPrompt,
    passwordPromptMessage,
    passwordDismissed,
    submitPassword,
    cancelPassword,
    retryPassword,
    onDocumentLoadStart,
    onDocumentLoadSuccess,
    onDocumentLoadError,
    onItemClick,
    currentPage,
    isLoading,
    error,
    handlePreviousPage,
    handleNextPage,
    zoom,
    headerActions,
    effectiveTotalPages,
    isInactive,
    inactiveSince,
    updateActivity,
  } = usePdfUrlFallbackViewer({
    file,
    linkId,
    documentId,
    totalPagesHint,
    allowDownload,
    guards,
    viewId,
    viewAssetToken,
    viewerId,
    organizationId,
    dataRoomId,
    versionNumber,
    isPreview,
    domain,
    domainKey,
  });
  // Mirror the fullscreen node into state so the password dialog's
  // container prop never reads a ref during render.
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const setFullscreenRefs = useCallback(
    (el: HTMLDivElement | null) => {
      fullscreenRef.current = el;
      setContainerEl(el);
    },
    [fullscreenRef],
  );

  if (!isComponentsLoaded) {
    return (
      <div ref={setFullscreenRefs} className="flex h-full min-h-0 flex-col">
        <ViewerSkeleton kind="pdf" />
      </div>
    );
  }

  if (error && !isPasswordRelatedLoadError(error)) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="max-w-[560px] px-3">
          <ViewerFileLoadError
            title={messages.thisPdfCouldntLoad}
            description={
              error instanceof Error && error.message
                ? error.message
                : messages.loadContentDescription
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div ref={setFullscreenRefs} className="flex h-full flex-col">
      <ViewerHeader
        navbar={navbar}
        actions={headerActions}
        badge={
          <ViewerHeaderBadges
            zoom={zoom}
            currentPage={currentPage || 1}
            totalPages={effectiveTotalPages}
            showPage={Boolean(effectiveTotalPages)}
          />
        }
      />
      <div
        className={cn("relative flex flex-1 overflow-hidden", "bg-background")}
      >
        {passwordDismissed ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="max-w-[560px] px-3">
              <ViewerFileLoadError
                title={messages.thisPdfCouldntLoad}
                description={messages.passwordRequired}
                onRetry={retryPassword}
              />
            </div>
          </div>
        ) : (
          <>
            {isLoading ? (
              <div className="absolute inset-0 z-10">
                <ViewerSkeleton kind="pdf" />
              </div>
            ) : null}
            <PdfDocumentCanvas
              documentComponent={Document}
              pageComponent={Page}
              file={file}
              options={documentOptions}
              onLoadStart={onDocumentLoadStart}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              onItemClick={onItemClick}
              onPassword={handlePassword}
              pageNumber={currentPage || 1}
              zoom={zoom}
              containerRef={containerRef}
              isFullscreen={isFullscreen}
              blur={blur}
            />
          </>
        )}
        <NavigationButtons
          currentPageNumber={currentPage || 1}
          maxPages={effectiveTotalPages}
          placement="bottom-dock"
          navDirection="horizontal"
          showPageIndicator={!isLargeScreen}
          showTooltips={isLargeScreen}
          onPreviousPage={handlePreviousPage}
          onNextPage={handleNextPage}
        />
      </div>
      <AwayPoster
        isVisible={isInactive}
        inactivityThreshold={60000}
        inactiveSince={inactiveSince}
        onDismiss={updateActivity}
      />
      <ScreenFencingGuard blocked={blocked} />
      <PdfPasswordDialog
        key={passwordPrompt.id}
        container={containerEl ?? undefined}
        open={passwordPrompt.isOpen}
        message={passwordPromptMessage}
        isIncorrect={passwordPrompt.reason === "incorrect"}
        onSubmit={submitPassword}
        onCancel={cancelPassword}
      />
    </div>
  );
}
