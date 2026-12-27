"use client";

import { useEffect, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { stripViewAuthParams } from "@/features/sharing";
import type { LinkViewSharedProps } from "@/features/viewer/components/app/chrome/nav/linkViewProps";
import { ViewerLoadErrorScreen } from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";
import { useViewBootstrap } from "@/features/viewer/components/app/shared/useViewBootstrap";
import {
  hasViewContent,
  linkHasViewerGate,
  toViewPayload,
  type ViewPayload,
} from "@/features/viewer/components/app/shared/viewTypes";
import { ViewAuthPage } from "@/features/viewer/components/app/ViewAuthPage";
import { DocumentViewer } from "@/features/viewer/components/app/viewer/viewers/document/DocumentViewer";
import {
  callViewApi,
  hasViewPayload,
  isViewErr,
} from "@/features/viewer/shared/utils/tracking/viewApi.ts";
import { shareInflightLoad } from "@/features/viewer/shared/view/analytics/shareInflightLoad.ts";
import { viewerEmailForApi } from "@/features/viewer/shared/view/links/access/linkAccess.ts";

export function DocumentLinkView({
  link,
  searchParams,
  userEmail,
  userId,
  dataroomSession,
  initialViewData,
  organizationName = null,
  isPreview: isPreviewProp = false,
}: LinkViewSharedProps) {
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const linkNonNull = link;
  const hasRestrictions = linkHasViewerGate(linkNonNull);
  const isAgreementLink = linkNonNull.document?.isAgreement ?? false;

  const ssrReady = Boolean(initialViewData && hasViewContent(initialViewData));

  const inviteLocked = searchParams["inviteLocked"] === "1";
  const urlEmail =
    typeof searchParams["email"] === "string"
      ? searchParams["email"]["trim"]()
      : "";

  const boot = useViewBootstrap<ViewPayload>({
    searchParams,
    isPreviewProp,
    initialPayload: initialViewData ?? null,
    initialLoading: Boolean(isAgreementLink) && !ssrReady,
    gateApplies: hasRestrictions || isAgreementLink,
    hasSession: (isPreview) =>
      Boolean(dataroomSession?.hasValidSession || isPreview),
    inviteEmailLocked: inviteLocked && Boolean(urlEmail),
    resetMode: "untilPayload",
    ssrReady,
    loadKey: ({ isPreview, previewToken, inviteToken }) =>
      [
        linkNonNull.id,
        linkNonNull.documentId ?? "",
        linkNonNull.dataRoomId ?? "",
        isPreview ? "preview" : (previewToken ?? ""),
        inviteToken ?? "",
        userEmail ?? "",
        userId ?? "",
        i18n.locale,
      ].join("\0"),
    load: async (ctx) => {
      if (!linkNonNull.documentId) return { status: "error" };
      try {
        const data = await shareInflightLoad(`doc-link:${ctx.loadKey}`, () =>
          callViewApi(
            {
              linkId: linkNonNull.id,
              email: viewerEmailForApi(linkNonNull, ctx.inviteToken, userEmail),
              documentId: linkNonNull.documentId,
              dataRoomId: linkNonNull.dataRoomId,
              preview: ctx.isPreview,
              previewToken: ctx.previewToken,
              userId,
              invite: ctx.inviteToken,
            },
            tr,
          ),
        );

        if (isViewErr(data)) {
          console.error("Failed to fetch view data:", data.message);
          return { status: "error" };
        }
        if (!hasViewPayload(data)) {
          console.error("Failed to fetch view data: missing document payload");
          return { status: "error" };
        }
        return { status: "ok", data: toViewPayload(data) };
      } catch (error: unknown) {
        console.error("Error fetching view data:", error);
        return { status: "error" };
      }
    },
    deferToMicrotask: true,
  });
  const {
    viewPayload,
    isLoading,
    loadFailed,
    needsAuthGate,
    isPreview,
    previewToken,
    inviteEmailLocked,
    onViewDataReady,
  } = boot;

  useEffect(() => {
    if (!ssrReady || !isAgreementLink) return;
    stripViewAuthParams();
  }, [ssrReady, isAgreementLink]);

  const pendingAgreementSsr = isAgreementLink && !ssrReady && !isPreview;
  const [prevPendingAgreementSsr, setPrevPendingAgreementSsr] =
    useState(pendingAgreementSsr);
  if (pendingAgreementSsr !== prevPendingAgreementSsr) {
    setPrevPendingAgreementSsr(pendingAgreementSsr);
    if (pendingAgreementSsr) {
      boot.setIsLoading(false);
    }
  }

  const showAuthPage = !viewPayload && !isLoading && needsAuthGate;

  if (showAuthPage) {
    return (
      <ViewAuthPage
        link={linkNonNull}
        searchParams={searchParams}
        onViewDataReady={onViewDataReady}
        userId={userId}
        userEmail={userEmail}
        dataroomSession={dataroomSession}
        inviteEmailLocked={inviteEmailLocked}
        inviteNameLocked={false}
      />
    );
  }

  if (!linkNonNull.documentId) {
    return <ViewerLoadErrorScreen />;
  }

  if (loadFailed && !viewPayload && !isLoading) {
    return <ViewerLoadErrorScreen />;
  }

  return (
    <DocumentViewer
      linkId={linkNonNull.id}
      documentId={linkNonNull.documentId}
      viewerDocument={linkNonNull.document}
      viewPayload={viewPayload}
      allowDownload={
        !isPreview && (viewPayload?.allowDownload ?? linkNonNull.allowDownload)
      }
      guards={
        viewPayload?.enableScreenshotProtection ??
        linkNonNull.enableScreenshotProtection
      }
      enableScreenFencing={viewPayload?.enableScreenFencing ?? false}
      enableSearch={viewPayload?.enableSearch ?? linkNonNull.enableSearch}
      organizationId={linkNonNull.organizationId || undefined}
      organizationName={organizationName}
      dataRoomId={linkNonNull.dataRoomId || undefined}
      viewerId={viewPayload?.viewerId}
      isPreview={isPreview}
      previewToken={previewToken}
      viewOrientation={
        viewPayload?.viewOrientation ?? linkNonNull.document?.viewOrientation
      }
      domain={linkNonNull.domain}
      domainKey={linkNonNull.key}
      enableAgreement={linkNonNull.enableAgreement ?? false}
      agreementDocumentId={linkNonNull.agreementDocumentId ?? null}
      customFields={viewPayload?.customFields}
    />
  );
}
