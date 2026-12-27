"use client";

import * as React from "react";
import { useRef } from "react";
import { Trans } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { Download } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import {
  buildDownloadAction,
  buildFullscreenAction,
} from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { ViewerSessionProvider } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { usePreviewMode } from "@/features/viewer/components/app/hooks/data/download/usePreviewMode";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";

import { ScreenFencingGuard } from "./ScreenFencingGuard";
import { ViewerHeader } from "./ViewerHeader";

interface DownloadOnlyViewerProps {
  linkId: string;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  documentId?: string | undefined;
  documentName?: string | undefined;
  allowDownload?: boolean | undefined;
  isPreview?: boolean | undefined;
  guards?: boolean | undefined;
}

export function DownloadOnlyViewer({
  linkId,
  viewId,
  viewAssetToken,
  documentId,
  documentName,
  allowDownload = true,
  isPreview = false,
  guards = false,
}: DownloadOnlyViewerProps) {
  const canDownload = allowDownload && !isPreview;
  const { handleDownload: viewerDownload, isDownloading } = useViewerDownload({
    linkId,
    viewId,
    viewAssetToken,
    documentId,
    allowDownload: canDownload,
    isPreview,
  });
  const handleDownload = viewerDownload;
  const preview = usePreviewMode(isPreview);
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(fullscreenRef);
  const navbar = useViewerNavbar({
    linkId,
  });
  const { messages } = navbar;

  const { focused, blocked } = useScreenFencing(guards);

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

    if (canDownload) {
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
    canDownload,
    isDownloading,
    handleDownload,
    messages,
    toggleFullscreen,
  ]);

  return (
    <ViewerSessionProvider
      value={{
        linkId,
        viewId,
        documentId,
        isPreview,
      }}
    >
      <div ref={fullscreenRef} className="flex h-full flex-col">
        <ViewerHeader navbar={navbar} actions={headerActions} />
        <div
          className={cn(
            "flex flex-1 items-center justify-center p-6",
            "bg-background",
          )}
        >
          <Card
            className={cn(
              "bg-card flex h-full w-full max-w-2xl flex-col gap-0 rounded-md border py-0 shadow-sm",
              guards && !focused && "blur-xl transition-all duration-300",
            )}
          >
            <CardContent className="flex min-h-0 flex-1 items-center justify-center p-6 md:p-10">
              <Empty className="border-0 p-0">
                <EmptyHeader>
                  {documentName && (
                    <div className="mb-4 flex w-full flex-col items-center gap-1">
                      <div className="text-xs font-medium tracking-wider text-inherit uppercase opacity-60">
                        <Trans>Document</Trans>
                      </div>
                      <h1 className="max-w-xl text-center text-2xl leading-tight font-light text-inherit">
                        {documentName}
                      </h1>
                    </div>
                  )}
                  <EmptyMedia variant="icon">
                    <Download className="size-6" />
                  </EmptyMedia>
                  <EmptyTitle>
                    {!canDownload
                      ? isPreview
                        ? messages.downloadDisabledPreviewMode
                        : messages.downloadNotAllowed
                      : documentName
                        ? messages.readyToDownload
                        : messages.download}
                  </EmptyTitle>
                  {canDownload ? (
                    <EmptyDescription>
                      {documentName
                        ? messages.documentNamedAvailable(documentName)
                        : messages.availableForDownload}
                    </EmptyDescription>
                  ) : isPreview ? (
                    <EmptyDescription>{preview.reason}</EmptyDescription>
                  ) : null}
                </EmptyHeader>
                {canDownload ? (
                  <EmptyContent>
                    <Button
                      onClick={handleDownload}
                      disabled={isDownloading()}
                      size="lg"
                      icon={<Download className="size-5" />}
                      text={messages.download}
                    />
                  </EmptyContent>
                ) : null}
              </Empty>
            </CardContent>
          </Card>
        </div>
        <ScreenFencingGuard blocked={blocked} />
      </div>
    </ViewerSessionProvider>
  );
}
