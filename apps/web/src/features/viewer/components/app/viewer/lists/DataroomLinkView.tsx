"use client";

import { useEffect, useMemo } from "react";
import dynamic from "next/dynamic";

import {
  computeInitialViewLoading,
  type LinkViewSharedProps,
} from "@/features/viewer/components/app/chrome/nav/linkViewProps";
import { ViewerLoadErrorScreen } from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { BootScreen } from "@/features/viewer/components/app/RoomViewer/BootScreen";
import { useViewBootstrap } from "@/features/viewer/components/app/shared/useViewBootstrap";
import {
  linkHasViewerGate,
  type ViewPayload,
} from "@/features/viewer/components/app/shared/viewTypes";
import { postDataroomView } from "@/features/viewer/components/app/view-auth/postDataroomView";
import { ViewAuthPage } from "@/features/viewer/components/app/ViewAuthPage";
import { shareInflightLoad } from "@/features/viewer/shared/view/analytics/shareInflightLoad.ts";
import { viewerEmailForApi } from "@/features/viewer/shared/view/links/access/linkAccess.ts";
import {
  startAssetRemint,
  syncViewAssetCookie,
} from "@/lib/tracking/syncViewAssetCookie";

const RoomViewer = dynamic(
  () =>
    import("@/features/viewer/components/app/RoomViewer/shell/RoomViewer").then(
      (m) => ({
        default: m.RoomViewer,
      }),
    ),
  {
    ssr: false,
    loading: () => <BootScreen />,
  },
);

export function DataroomLinkView({
  link: linkInput,
  uploadPlanKey,
  searchParams,
  userEmail,
  userId,
  dataroomSession,
  organizationName = null,
  isPreview: isPreviewProp = false,
}: LinkViewSharedProps) {
  const messages = useViewerMessages();
  const link = linkInput;
  const hasRestrictions = linkHasViewerGate(link);
  const dataroomId = link.dataRoomId ?? undefined;

  const folderParam = searchParams["folder"];
  const folderIdFromUrl = useMemo(() => {
    return typeof folderParam === "string" && folderParam.length > 0
      ? folderParam
      : null;
  }, [folderParam]);

  const boot = useViewBootstrap<ViewPayload>({
    searchParams,
    isPreviewProp,
    initialPayload: null,
    initialLoading: ({ isPreview }) =>
      computeInitialViewLoading(
        link,
        hasRestrictions,
        dataroomSession,
        searchParams,
        isPreview,
      ),
    gateApplies: hasRestrictions,
    hasSession: (isPreview) =>
      Boolean(dataroomSession?.hasValidSession || isPreview),
    resetMode: "always",
    // Bucket, not identity — session churn within one load shouldn't re-fire the view.
    loadKey: ({ isPreview, previewToken, inviteToken }) => {
      const email = isPreview
        ? userEmail || ""
        : dataroomSession?.email || userEmail || "";
      return [
        link.id,
        dataroomId,
        isPreview ? "preview" : (previewToken ?? ""),
        inviteToken ?? "",
        email,
        userId ?? "",
        dataroomSession?.hasValidSession ? "1" : "",
      ].join("\0");
    },
    load: async (ctx) => {
      try {
        if (!dataroomId) {
          throw new Error("Dataroom link is missing its data room");
        }
        const email = ctx.isPreview
          ? userEmail || ""
          : dataroomSession?.email || userEmail || "";
        const data = await shareInflightLoad(
          hasRestrictions
            ? `room-session:${ctx.loadKey}`
            : `room-open:${ctx.loadKey}`,
          () =>
            postDataroomView(
              {
                linkId: link.id,
                dataRoomId: dataroomId,
                viewType: "DATAROOM_VIEW",
                email: hasRestrictions
                  ? email
                  : viewerEmailForApi(link, ctx.inviteToken, userEmail),
                preview: ctx.isPreview,
                previewToken: ctx.previewToken,
                userId,
                ...(hasRestrictions ? {} : { invite: ctx.inviteToken }),
              },
              {
                unauthorized: hasRestrictions
                  ? messages.unauthorized
                  : messages.genericError,
                genericError: messages.genericError,
                emptyServerResponse: messages.emptyServerResponse,
                invalidServerResponse: messages.invalidServerResponse,
              },
            ),
        );

        if (
          !hasRestrictions &&
          data.message &&
          data.message !== "View recorded"
        ) {
          return { status: "error" };
        }

        return {
          status: "ok",
          data: {
            viewId: data.viewId || dataroomSession?.viewId,
            viewerId: data.viewerId || dataroomSession?.viewerId,
            viewAssetToken: data.viewAssetToken,
            previewData: data.previewData ?? undefined,
            viewerEmail:
              data.viewerEmail ||
              dataroomSession?.email ||
              userEmail ||
              undefined,
          },
        };
      } catch {
        return { status: "error" };
      }
    },
  });
  const {
    viewPayload,
    setViewPayload: setViewData,
    isLoading,
    loadFailed,
    needsAuthGate,
    isPreview,
    previewToken,
    inviteEmailLocked,
  } = boot;

  useEffect(() => {
    const token = viewPayload?.viewAssetToken ?? null;
    syncViewAssetCookie(link.id, token);
    return startAssetRemint(link.id);
  }, [link.id, viewPayload?.viewAssetToken]);

  if (!viewPayload && needsAuthGate) {
    return (
      <ViewAuthPage
        link={link}
        searchParams={searchParams}
        onViewDataReady={setViewData}
        userId={userId}
        userEmail={userEmail}
        dataroomSession={dataroomSession}
        inviteEmailLocked={inviteEmailLocked}
      />
    );
  }

  if (!dataroomId) {
    return <ViewerLoadErrorScreen />;
  }

  if (loadFailed && !viewPayload && !isLoading) {
    return <ViewerLoadErrorScreen />;
  }

  return (
    <RoomViewer
      linkId={link.id}
      dataRoomId={dataroomId}
      previewData={viewPayload?.previewData}
      isFetchingPreview={isLoading}
      viewId={viewPayload?.viewId}
      viewAssetToken={viewPayload?.viewAssetToken}
      viewerId={viewPayload?.viewerId}
      viewerEmail={
        viewPayload?.viewerEmail || dataroomSession?.email || userEmail || null
      }
      isPreview={isPreview}
      previewToken={previewToken}
      organizationId={link.organizationId}
      domain={link.domain}
      domainKey={link.key}
      enableIndexFile={Boolean(link.enableIndexFile)}
      folderIdFromUrl={folderIdFromUrl}
      viewerUploadEnabled={Boolean(link.viewerUploadEnabled)}
      uploadPlanKey={uploadPlanKey ?? null}
      hasTasks={Boolean(link.hasTasks)}
      guards={link.enableScreenshotProtection}
      viewerManagePermissions={link.viewerManagePermissions ?? null}
      viewerFolderUploadEnabled={Boolean(link.viewerFolderUploadEnabled)}
      linkDescription={link.description ?? null}
      organizationName={organizationName}
    />
  );
}
