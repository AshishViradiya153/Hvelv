"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

import { Card, CardContent } from "@hvelv/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { FolderOpen } from "@hvelv/ui/components/icons";

import type { DataroomPreview } from "@/features/datarooms/server";
import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import { ViewerChromeHost } from "@/features/viewer/components/app/chrome/nav/viewerChrome";
import { ViewerSessionProvider } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { VIEWER_DATAROOM_LAYOUT } from "@/features/viewer/shared/branding/viewerBrandKit.ts";

import { useViewerBrandKit } from "../../branding";
import { RoomViewerBootBody } from "../BootScreen";
import { BrandBanner } from "../BrandBanner";
import { BrandHeader } from "../BrandHeader";
import { RoomViewerLayout } from "./RoomViewerLayout";
import { useRoomDownloads } from "./useRoomDownloads";
import { useRoomViewerState } from "./useRoomViewerState";

interface RoomViewerProps {
  linkId: string;
  dataRoomId: string;
  isFetchingPreview: boolean;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  previewData?: DataroomPreview | null | undefined;
  organizationId: string;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  isPreview: boolean;
  previewToken?: string | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  enableIndexFile?: boolean | undefined;
  folderIdFromUrl?: string | null | undefined;
  viewerUploadEnabled?: boolean | undefined;
  uploadPlanKey?: import("@hvelv/stripe/catalog").PlanKey | null | undefined;
  hasTasks?: boolean | undefined;
  guards?: boolean | undefined;
  viewerManagePermissions?: readonly string[] | null | undefined;
  viewerFolderUploadEnabled?: boolean | undefined;
  linkDescription?: string | null | undefined;
  organizationName?: string | null | undefined;
}

export function RoomViewer({
  linkId,
  dataRoomId,
  isFetchingPreview,
  previewData: initialPreviewData,
  viewId,
  viewAssetToken,
  viewerId,
  viewerEmail = null,
  organizationId,
  isPreview,
  previewToken,
  domain,
  domainKey,
  enableIndexFile = false,
  folderIdFromUrl = null,
  viewerUploadEnabled = false,
  uploadPlanKey = null,
  hasTasks = false,
  guards = false,
  viewerManagePermissions = null,
  viewerFolderUploadEnabled = false,
  linkDescription = null,
  organizationName = null,
}: RoomViewerProps) {
  const messages = useViewerMessages();
  const pathname = usePathname();
  const brandKit = useViewerBrandKit();

  const { blur, blocked } = useScreenFencing(guards);

  const room = useRoomViewerState({
    linkId,
    dataRoomId,
    isFetchingPreview,
    initialPreviewData,
    folderIdFromUrl,
    pathname,
  });

  const uploadsTab = React.useMemo(
    () => ({
      enabled: viewerUploadEnabled,
      description: linkDescription,
      organizationName,
      initialManagePermissions: viewerManagePermissions,
      allowFolderUpload: viewerFolderUploadEnabled,
    }),
    [
      viewerUploadEnabled,
      linkDescription,
      organizationName,
      viewerManagePermissions,
      viewerFolderUploadEnabled,
    ],
  );

  const tasksTab = React.useMemo(
    () => ({
      enabled: hasTasks,
      description: linkDescription,
      initialManagePermissions: viewerManagePermissions,
      allowFolderUpload: viewerFolderUploadEnabled,
    }),
    [
      hasTasks,
      linkDescription,
      viewerManagePermissions,
      viewerFolderUploadEnabled,
    ],
  );

  const downloads = useRoomDownloads({
    linkId,
    viewerEmail,
    isPreview,
    viewId,
    viewAssetToken,
    previewData: room.preview,
    enableIndexFile,
  });

  const viewerSession = React.useMemo(
    () => ({
      linkId,
      dataRoomId,
      organizationId,
      viewId,
      viewAssetToken,
      viewerId,
      viewerEmail,
      previewToken,
      domain,
      domainKey,
      isPreview,
    }),
    [
      linkId,
      dataRoomId,
      organizationId,
      viewId,
      viewAssetToken,
      viewerId,
      viewerEmail,
      previewToken,
      domain,
      domainKey,
      isPreview,
    ],
  );

  const contentLayout =
    brandKit?.dataroomContentLayout ?? VIEWER_DATAROOM_LAYOUT;

  const chrome = (
    <ViewerChromeHost
      className="min-h-svh overflow-x-clip"
      renderHeader={() => (
        <>
          <BrandHeader />
          <BrandBanner />
        </>
      )}
    >
      {!room.preview ? (
        isFetchingPreview ? (
          <RoomViewerBootBody contentLayout={contentLayout} />
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <Card className="bg-card flex min-h-[min(60svh,32rem)] w-full max-w-2xl flex-col gap-0 rounded-md border py-0 shadow-sm">
              <CardContent className="flex min-h-0 flex-1 items-center justify-center p-6 md:p-10">
                <Empty className="border-0 p-0">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <FolderOpen className="text-muted-foreground h-6 w-6" />
                    </EmptyMedia>
                    <EmptyTitle>{messages.noDataroomData}</EmptyTitle>
                    <EmptyDescription>
                      {messages.loadContentDescription}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </CardContent>
            </Card>
          </div>
        )
      ) : (
        <RoomViewerLayout
          contentLayout={contentLayout}
          linkId={linkId}
          previewData={room.preview}
          isAwaitingPreview={isFetchingPreview}
          contentBlur={blur}
          navigateToFolder={room.navigateToFolder}
          breadcrumbs={room.breadcrumbs}
          viewerId={viewerId}
          viewId={viewId}
          viewAssetToken={viewAssetToken}
          organizationId={organizationId}
          isPreview={isPreview}
          previewToken={previewToken}
          folderStats={room.folderStats}
          currentItems={room.currentItems}
          hasDownloadableItems={downloads.hasDownloadableItems}
          handleBulkDownload={downloads.handleBulkDownload}
          exportNotifyEmail={downloads.resolveNotifyEmail}
          handleIndexDownload={downloads.handleIndexDownload}
          enableIndexFile={enableIndexFile}
          domain={domain}
          domainKey={domainKey}
          viewerUploadEnabled={viewerUploadEnabled}
          uploadPlanKey={uploadPlanKey}
          uploadsTab={uploadsTab}
          tasksTab={tasksTab}
        />
      )}
      {room.preview ? <ScreenFencingGuard blocked={blocked} /> : null}
    </ViewerChromeHost>
  );

  return (
    <ViewerSessionProvider value={viewerSession}>
      {room.preview ? downloads.exportEmailDialog : null}
      {chrome}
    </ViewerSessionProvider>
  );
}
