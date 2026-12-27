"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { Upload } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { useFileRequestMessages } from "@/features/sharing";
import {
  computeInitialViewLoading,
  type LinkViewSharedProps,
} from "@/features/viewer/components/app/chrome/nav/linkViewProps";
import { ViewerChromeHost } from "@/features/viewer/components/app/chrome/nav/viewerChrome";
import { VIEWER_STICKY_NAV } from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import { ViewerSessionProvider } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { BrandBanner } from "@/features/viewer/components/app/RoomViewer/BrandBanner";
import { parseAuthResult } from "@/features/viewer/components/app/shared/collectAuthClient";
import { useViewBootstrap } from "@/features/viewer/components/app/shared/useViewBootstrap";
import {
  linkHasViewerGate,
  type ViewPayload,
} from "@/features/viewer/components/app/shared/viewTypes";
import { ViewAuthPage } from "@/features/viewer/components/app/ViewAuthPage";
import { isCollectSessionReady } from "@/features/viewer/shared/session/match.ts";
import { callViewApi } from "@/features/viewer/shared/utils/tracking/viewApi.ts";
import { shareInflightLoad } from "@/features/viewer/shared/view/analytics/shareInflightLoad.ts";
import { completeViewAccess } from "@/features/viewer/shared/view/auth/gate/viewAccessClient.ts";

function FileRequestViewLoading() {
  const messages = useFileRequestMessages();
  return (
    <div className="bg-background flex min-h-0 flex-1 items-center justify-center p-6">
      <div className="flex min-h-52 w-full max-w-3xl flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-6 text-center">
        <p className="text-base font-medium">{messages.uploadDocuments}</p>
        <p className="text-muted-foreground text-sm">
          {messages.dragDropFiles}
        </p>
        <Upload className="text-muted-foreground size-8" />
        <Button
          variant="default"
          size="sm"
          disabled
          icon={<Upload className="h-4 w-4" />}
          text={messages.upload}
        />
      </div>
    </div>
  );
}

/** Lazy Uppy - keep auth chrome free of upload JS/CSS. */
const FileRequestView = dynamic(
  () =>
    import("./FileRequestView").then((m) => ({ default: m.FileRequestView })),
  {
    loading: FileRequestViewLoading,
  },
);

function CollectChrome({
  linkId,
  isPreview,
  viewId,
  viewerEmail,
  documentId,
  dataRoomId,
  organizationId,
  children,
}: {
  linkId: string;
  isPreview: boolean;
  viewId?: string | undefined;
  viewerEmail?: string | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  organizationId?: string | undefined;
  children: React.ReactNode;
}) {
  const navbar = useViewerNavbar({
    linkId,
    isPreview,
  });

  return (
    <ViewerSessionProvider
      value={{
        linkId,
        isPreview,
        viewId,
        viewerEmail,
        documentId,
        dataRoomId,
        organizationId,
      }}
    >
      <ViewerChromeHost
        className="min-h-svh overflow-x-clip"
        renderHeader={(slot) => (
          <>
            <div
              className={cn(
                "border-b border-black/10 dark:border-white/10",
                VIEWER_STICKY_NAV,
              )}
            >
              <ViewerHeader
                host
                navbar={navbar}
                actions={slot?.actions}
                badge={slot?.badge}
                mobileMenuButton={slot?.mobileMenuButton}
                className="border-0 bg-transparent"
                containerClassName="px-6 sm:px-24 lg:px-24"
              />
            </div>
            <BrandBanner />
          </>
        )}
      >
        <div className="relative min-h-0 flex-1">{children}</div>
      </ViewerChromeHost>
    </ViewerSessionProvider>
  );
}

function hasCollectSession(
  session: LinkViewSharedProps["collectSession"],
): boolean {
  return Boolean(session?.hasValidSession && isCollectSessionReady(session));
}

export function CollectView({
  link,
  organizationName = null,
  uploadPlanKey,
  searchParams,
  userEmail,
  userId,
  collectSession,
  isPreview: isPreviewProp = false,
}: LinkViewSharedProps) {
  const { i18n } = useLingui();
  const tr = React.useMemo(() => msgTr(i18n), [i18n]);
  const linkNonNull = link;
  const hasRestrictions = linkHasViewerGate(linkNonNull);

  const boot = useViewBootstrap<ViewPayload>({
    searchParams,
    isPreviewProp,
    initialPayload: (() => {
      const session = collectSession;
      if (!session || !hasCollectSession(session)) return null;
      return {
        viewId: session.viewId ?? "",
        viewerId: session.viewerId ?? null,
        viewerEmail: session.email,
      };
    })(),
    initialLoading: ({ isPreview }) => {
      if (hasCollectSession(collectSession) && !isPreview) return false;
      return computeInitialViewLoading(
        linkNonNull,
        hasRestrictions,
        collectSession,
        searchParams,
        isPreview,
      );
    },
    gateApplies: hasRestrictions,
    hasSession: (isPreview) => isPreview || hasCollectSession(collectSession),
    // Acquired payloads are never discarded on loadKey/session change.
    resetMode: "none",
    loadKey: ({ isPreview, previewToken, inviteToken }) =>
      [
        linkNonNull.id,
        isPreview ? "preview" : (previewToken ?? ""),
        inviteToken ?? "",
        userEmail ?? "",
        userId ?? "",
        i18n.locale,
      ].join("\0"),
    loadGate: ({ isPreview, viewPayload }) =>
      !viewPayload &&
      (isPreview || (!hasCollectSession(collectSession) && !hasRestrictions)),
    load: async (ctx) => {
      const email = userEmail || "";
      try {
        const data = await shareInflightLoad(`collect:${ctx.loadKey}`, () =>
          callViewApi(
            {
              linkId: linkNonNull.id,
              email: email || undefined,
              preview: ctx.isPreview,
              previewToken: ctx.previewToken,
              userId,
              invite: ctx.inviteToken,
            },
            tr,
          ),
        );
        const auth = parseAuthResult(data, {
          linkId: linkNonNull.id,
          email,
        });
        if (!auth) {
          return { status: "error" };
        }
        return {
          status: "ok",
          data: {
            viewId: auth.viewId,
            viewerId: auth.viewerId,
            viewerEmail: auth.viewerEmail || email || undefined,
          },
        };
      } catch (error: unknown) {
        console.error("Error loading collect view:", error);
        return { status: "error" };
      }
    },
    applyResult: (result, controls) => {
      if (result.status === "ok") {
        completeViewAccess({
          setViewData: controls.setViewPayload,
          data: result.data,
          cleanUrl: true,
        });
      }
      controls.setIsLoading(false);
    },
  });
  const {
    viewPayload,
    isLoading,
    needsAuthGate,
    hasValidSession,
    isPreview,
    inviteEmailLocked,
  } = boot;
  const setViewData = boot.setViewPayload;

  if (!viewPayload && needsAuthGate) {
    return (
      <ViewAuthPage
        link={linkNonNull}
        organizationName={organizationName}
        searchParams={searchParams}
        onViewDataReady={setViewData}
        userId={userId}
        userEmail={userEmail}
        documentId={linkNonNull.documentId ?? undefined}
        collectSession={collectSession}
        inviteEmailLocked={inviteEmailLocked}
      />
    );
  }

  return (
    <CollectChrome
      linkId={linkNonNull.id}
      isPreview={isPreview}
      viewId={viewPayload?.viewId ?? collectSession?.viewId ?? undefined}
      viewerEmail={
        viewPayload?.viewerEmail ??
        collectSession?.email ??
        userEmail ??
        undefined
      }
      documentId={linkNonNull.documentId ?? undefined}
      dataRoomId={linkNonNull.dataRoomId ?? undefined}
      organizationId={linkNonNull.organizationId}
    >
      <FileRequestView
        key={linkNonNull.id}
        link={linkNonNull}
        organizationName={organizationName}
        uploadPlanKey={uploadPlanKey ?? null}
        authReady={Boolean(viewPayload) || hasValidSession}
        authPending={isLoading && !viewPayload}
        isPreview={isPreview}
        viewerId={viewPayload?.viewerId ?? collectSession?.viewerId ?? null}
      />
    </CollectChrome>
  );
}
