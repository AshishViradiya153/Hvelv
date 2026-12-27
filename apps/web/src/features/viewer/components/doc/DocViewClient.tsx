"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { DocProfile } from "@/features/content/server";
import { ViewerBrandKitProvider } from "@/features/viewer/components/app/branding";
import { ViewerFileLoadError } from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";
import { useViewBootstrap } from "@/features/viewer/components/app/shared/useViewBootstrap";
import { useViewPreview } from "@/features/viewer/components/app/shared/useViewPreview";
import {
  linkHasViewerGate,
  toViewPayload,
  type DocumentViewPayload,
} from "@/features/viewer/components/app/shared/viewTypes";
import { PoweredByBadge } from "@/features/viewer/components/app/view-auth/PoweredByBadge";
import { ViewAuthPage } from "@/features/viewer/components/app/ViewAuthPage";
import { DocumentViewer } from "@/features/viewer/components/app/viewer/viewers/document/DocumentViewer";
import type { ViewerColorSchemeHint } from "@/features/viewer/server/branding/viewerAppearanceBoot";
import {
  callViewApi,
  hasViewPayload,
  isViewErr,
  isViewOk,
} from "@/features/viewer/shared/utils/tracking/viewApi.ts";
import { shareInflightLoad } from "@/features/viewer/shared/view/analytics/shareInflightLoad.ts";
import { viewerEmailForApi } from "@/features/viewer/shared/view/links/access/linkAccess.ts";
import type { LinkContext } from "@/lib/actions/linkData";
import {
  startAssetRemint,
  syncViewAssetCookie,
} from "@/lib/tracking/syncViewAssetCookie";

interface DocViewClientProps {
  link: NonNullable<LinkContext["link"]>;
  brandKit?: LinkContext["brandKit"] | undefined;
  colorSchemeHint?: ViewerColorSchemeHint | null | undefined;
  openedDocumentProfile: DocProfile | null;
  documentId: string;
  dataRoomId: string;
  searchParams: { [key: string]: string | string[] | undefined };
  userEmail?: string | null | undefined;
  userId?: string | null | undefined;
  dataroomSession?: LinkContext["dataroomSession"] | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  isPreview?: boolean | undefined;
  organizationName?: string | null | undefined;
}

const AUTH_CODES = new Set([
  "AUTH_EMAIL_REQUIRED",
  "AUTH_EMAIL_INVALID",
  "AUTH_PASSWORD_REQUIRED",
  "AUTH_PASSWORD_INVALID",
  "AUTH_AGREEMENT_REQUIRED",
  "AUTH_FORBIDDEN",
]);

export function DocViewClient({
  link,
  brandKit,
  colorSchemeHint = null,
  openedDocumentProfile,
  documentId,
  dataRoomId,
  searchParams,
  userEmail,
  userId,
  dataroomSession,
  domain,
  domainKey,
  isPreview: isPreviewProp = false,
  organizationName = null,
}: DocViewClientProps) {
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const linkNonNull = link;

  const hasRestrictions = linkHasViewerGate(linkNonNull);
  const { isPreview: initialIsPreview } = useViewPreview(
    searchParams,
    isPreviewProp,
  );
  const bootHasSession = (preview: boolean) =>
    Boolean(dataroomSession?.hasValidSession || preview);
  const [authRequired, setAuthRequired] = useState(
    () => hasRestrictions && !bootHasSession(initialIsPreview),
  );

  const viewerDocument = openedDocumentProfile ?? linkNonNull.document ?? null;

  const boot = useViewBootstrap<DocumentViewPayload>({
    searchParams,
    isPreviewProp,
    initialPayload: null,
    initialLoading: ({ needsAuthGate }) => !needsAuthGate,
    gateApplies: hasRestrictions,
    hasSession: (isPreview) =>
      Boolean(dataroomSession?.hasValidSession || isPreview),
    resetMode: "always",
    onScopeReset: () => setAuthRequired(false),
    loadKey: ({ isPreview, previewToken, inviteToken }) => {
      const email = viewerEmailForApi(
        linkNonNull,
        inviteToken,
        isPreview ? userEmail : dataroomSession?.email || userEmail,
      );
      return [
        linkNonNull.id,
        documentId,
        dataRoomId,
        isPreview ? "preview" : (previewToken ?? ""),
        inviteToken ?? "",
        email,
        userId ?? "",
        i18n.locale,
      ].join("\0");
    },
    load: (ctx) =>
      shareInflightLoad(ctx.loadKey, async () => {
        const email = viewerEmailForApi(
          linkNonNull,
          ctx.inviteToken,
          ctx.isPreview ? userEmail : dataroomSession?.email || userEmail,
        );
        try {
          const response = await callViewApi(
            {
              linkId: linkNonNull.id,
              documentId,
              dataRoomId,
              email,
              preview: ctx.isPreview,
              previewToken: ctx.previewToken,
              userId,
              invite: ctx.inviteToken,
            },
            tr,
          );

          if (isViewErr(response)) {
            console.error("Failed to fetch view data:", response.message);
            const needsAuth =
              (response.code != null && AUTH_CODES.has(response.code)) ||
              response.resetVerification === true;
            return {
              status:
                needsAuth || (!bootHasSession(ctx.isPreview) && hasRestrictions)
                  ? "auth"
                  : "error",
            };
          }

          if (isViewOk(response) && response.type === "email-verification") {
            return { status: "auth" };
          }

          if (!hasViewPayload(response)) {
            console.error(
              "Failed to fetch view data: missing document payload",
            );
            return {
              status:
                !bootHasSession(ctx.isPreview) && hasRestrictions
                  ? "auth"
                  : "error",
            };
          }

          return { status: "ok", data: toViewPayload(response) };
        } catch (error: unknown) {
          console.error("Error fetching document:", error);
          return { status: "error" };
        }
      }),
    applyResult: (result, controls) => {
      if (result.status === "ok") {
        controls.setViewPayload(result.data);
        setAuthRequired(false);
        controls.setLoadFailed(false);
      } else if (result.status === "auth") {
        setAuthRequired(true);
        controls.setViewPayload(null);
        controls.setLoadFailed(false);
      } else {
        controls.setViewPayload(null);
        setAuthRequired(false);
        controls.setLoadFailed(true);
      }
      controls.setIsLoading(false);
    },
  });
  const {
    viewPayload,
    isLoading,
    loadFailed,
    isPreview,
    previewToken,
    inviteEmailLocked,
  } = boot;

  useEffect(() => {
    const token = viewPayload?.viewAssetToken ?? null;
    syncViewAssetCookie(linkNonNull.id, token, documentId);
    return startAssetRemint(linkNonNull.id, documentId);
  }, [linkNonNull.id, documentId, viewPayload?.viewAssetToken]);

  const { setViewPayload, setLoadFailed, setIsLoading } = boot;
  const onViewDataReady = useCallback(
    (data: DocumentViewPayload) => {
      setViewPayload(data);
      setAuthRequired(false);
      setLoadFailed(false);
      setIsLoading(false);
    },
    [setViewPayload, setLoadFailed, setIsLoading],
  );

  const allowDownload = !isPreview && viewPayload?.canDownload === true;

  const body = renderDocBody({
    showAuthPage: !isLoading && authRequired && !viewPayload && hasRestrictions,
    loadFailed: loadFailed && !isLoading && !viewPayload,
  });

  return (
    <ViewerBrandKitProvider
      brandKit={brandKit ?? null}
      colorSchemeHint={colorSchemeHint}
    >
      {body}
    </ViewerBrandKitProvider>
  );

  function renderDocBody({
    showAuthPage,
    loadFailed,
  }: {
    showAuthPage: boolean;
    loadFailed: boolean;
  }) {
    if (showAuthPage) {
      return (
        <ViewAuthPage
          link={linkNonNull}
          searchParams={searchParams}
          onViewDataReady={onViewDataReady}
          userId={userId}
          userEmail={userEmail}
          documentId={documentId}
          dataRoomId={dataRoomId}
          dataroomSession={dataroomSession}
          inviteEmailLocked={inviteEmailLocked}
        />
      );
    }

    if (loadFailed) {
      return (
        <div className="flex min-h-svh flex-col p-4">
          <div className="flex flex-1 items-center justify-center">
            <div className="max-w-[560px]">
              <ViewerFileLoadError />
            </div>
          </div>
          <PoweredByBadge />
        </div>
      );
    }

    return (
      <DocumentViewer
        linkId={linkNonNull.id}
        documentId={documentId}
        viewerDocument={viewerDocument}
        guards={
          viewPayload?.enableScreenshotProtection ??
          linkNonNull.enableScreenshotProtection
        }
        enableScreenFencing={viewPayload?.enableScreenFencing ?? false}
        enableSearch={linkNonNull.enableSearch}
        organizationId={linkNonNull.organizationId || undefined}
        organizationName={organizationName}
        dataRoomId={dataRoomId}
        isPreview={isPreview}
        previewToken={previewToken}
        domain={domain}
        domainKey={domainKey}
        enableAgreement={linkNonNull.enableAgreement ?? false}
        agreementDocumentId={linkNonNull.agreementDocumentId ?? null}
        customFields={viewPayload?.customFields}
        viewPayload={viewPayload}
        allowDownload={allowDownload}
        enableQA={viewPayload?.enableQA ?? false}
        viewerId={viewPayload?.viewerId}
        viewOrientation={
          viewPayload?.viewOrientation ?? viewerDocument?.viewOrientation
        }
      />
    );
  }
}
