import "server-only";

import { cookies, headers } from "next/headers";

import { policyHash } from "@/features/viewer/server/session/resolveSession";
import { createViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  createViewSessionToken,
  loadViewSessionAnchor,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { readAnalyticsFromCookies } from "@/features/viewer/server/utils/tracking/analyticsProof";
import {
  isPrefetchRequest,
  shouldMintOpenDocSsrView,
} from "@/features/viewer/server/view/flows/ssr/openDocSsrMint";
import {
  scheduleNewViewEffects,
  trySetAnalyticsProofCookie,
  trySetViewAssetCookie,
  trySetViewSessionCookie,
} from "@/features/viewer/server/view/flows/ssr/ssrDocumentViewEffects";
import type { SsrLinkRow } from "@/features/viewer/server/view/flows/ssr/ssrDocumentViewTypes";
import {
  loadOpenDocSsrSource,
  type OpenDocSsrSource,
} from "@/features/viewer/server/view/flows/ssr/ssrOpenDocSource";
import { resolveLinkCapabilities } from "@/features/viewer/server/view/links/viewerLinkPolicy";
import {
  createDocViewSession,
  documentIsDownloadOnly,
  resumeViewFromProof,
  type ViewIdentityFields,
} from "@/features/viewer/server/view/sessions/createViewSession";
import {
  buildViewPayload,
  type ViewDocVersion,
  type ViewPayload,
} from "@/features/viewer/server/view/viewPayload";
import { viewBaseUrl } from "@/features/viewer/shared/view/links/loads/buildViewAssetUrl.ts";
import { isBotUserAgent } from "@/lib/utils/userAgent";

interface SsrDocumentView {
  viewData: Omit<ViewPayload, "file" | "fileType"> & {
    file?: string | undefined;
    fileType?: string | undefined;
  };
  analyticsProof: string;
}

export type { OpenDocSsrSource };
export { loadOpenDocSsrSource };

export async function loadSsrDocumentView(
  linkId: string,
  expectedDocumentId: string | null,
  identity?: ViewIdentityFields | null,
  options?: { source?: OpenDocSsrSource | null | undefined },
): Promise<SsrDocumentView | null> {
  if (!expectedDocumentId) return null;

  try {
    const headerList = await headers();
    if (
      !shouldMintOpenDocSsrView({
        isBot: isBotUserAgent(headerList.get("user-agent")),
        userAgent: headerList.get("user-agent"),
        isPrefetch: isPrefetchRequest(headerList),
      })
    ) {
      return null;
    }

    const source =
      options?.source !== undefined
        ? options.source
        : await loadOpenDocSsrSource(linkId, expectedDocumentId);
    if (!source) return null;
    const {
      linkRow,
      docVersionRow,
      documentId,
      organizationId,
      docVersion,
      document,
    } = source;

    const isAgreementDocument = Boolean(docVersionRow.document.isAgreement);
    const cookieStore = await cookies();
    const proof = readAnalyticsFromCookies(cookieStore, linkId);
    const resumed = await resumeViewFromProof({
      linkId,
      documentId,
      proof,
      expectedPolicyHash: policyHash(linkRow),
    });

    const viewerName =
      identity?.viewerName?.trim() || resumed?.viewerName?.trim() || null;

    const sessionIdentity: ViewIdentityFields | undefined = viewerName
      ? {
          viewerName,
          viewerEmail: identity?.viewerEmail ?? resumed?.viewerEmail ?? null,
          viewerId: identity?.viewerId ?? resumed?.viewerId ?? null,
          verified: identity?.verified,
        }
      : undefined;

    const session = await createDocViewSession({
      linkId,
      organizationId,
      documentId,
      document,
      proof,
      versionNumber: docVersion.versionNumber,
      documentVersionId: docVersion.id,
      identity: sessionIdentity,
      isAgreementDocument,
      enableAgreement: linkRow.enableAgreement,
      resumed,
      policyHash: policyHash(linkRow),
    });

    return finalizeSsrDocumentView({
      headersList: new Headers(headerList),
      linkRow,
      linkId,
      organizationId,
      documentId,
      docVersion,
      document,
      viewId: session.viewId,
      viewerId: session.viewerId,
      viewerEmail: sessionIdentity?.viewerEmail ?? null,
      viewerName: sessionIdentity?.viewerName ?? null,
      analyticsProof: session.analyticsProof,
      assetToken: session.assetToken,
      scheduleEffects: session.isNewView,
    });
  } catch (error) {
    console.error(`Failed to server-render view for link ${linkId}:`, error);
    return null;
  }
}

async function finalizeSsrDocumentView(params: {
  headersList?: Headers | undefined;
  linkRow: SsrLinkRow;
  linkId: string;
  organizationId: string;
  documentId: string;
  docVersion: ViewDocVersion & { id: string };
  document: {
    downloadOnly: boolean | null;
    type: string | null;
    fileSize: number | null;
    versions: Array<{ contentType: string | null }>;
  } | null;
  viewId: string;
  viewerId: string | null;
  viewerEmail: string | null;
  viewerName: string | null;
  analyticsProof: string;
  assetToken?: string | undefined;
  scheduleEffects: boolean;
}): Promise<SsrDocumentView> {
  const {
    headersList,
    linkRow,
    linkId,
    organizationId,
    documentId,
    docVersion,
    document,
    viewId,
    viewerId,
    viewerEmail,
    viewerName,
    analyticsProof,
    scheduleEffects,
  } = params;

  const capabilities = await resolveLinkCapabilities(
    {
      enableWatermark: linkRow.enableWatermark,
      enableScreenshotProtection: linkRow.enableScreenshotProtection,
      enableScreenFencing: linkRow.enableScreenFencing,
      enableSearch: linkRow.enableSearch,
      allowDownload: linkRow.allowDownload,
    },
    organizationId,
  );

  const viewPayload = await buildViewPayload({
    link: {
      documentId: linkRow.documentId,
      name: linkRow.name,
      enableWatermark: linkRow.enableWatermark,
      pauseWhenMuted: linkRow.pauseWhenMuted,
      disablePlaybackSpeedChange: linkRow.disablePlaybackSpeedChange,
      disableFastForward: linkRow.disableFastForward,
      customFields: linkRow.CustomFields,
    },
    linkId,
    documentId,
    docVersion,
    documentVersionId: docVersion.id,
    baseUrl: viewBaseUrl(),
    email: viewerEmail,
    viewAssetToken:
      params.assetToken ??
      createViewAssetToken({
        linkId,
        viewId,
        documentId,
        versionId: docVersion.id,
        policyHash: policyHash(linkRow),
      }),
    isPreview: false,
    viewId,
    viewerId,
    hasVerificationToken: false,
    isDataroomDocument: false,
    canDownloadDocument: capabilities.allowDownload,
    enableQA: capabilities.enableQA,
    isTeamMember: false,
    allowDownload: capabilities.allowDownload,
    enableSearch: capabilities.enableSearch,
    enableScreenshotProtection: capabilities.enableScreenshotProtection,
    enableScreenFencing: capabilities.enableScreenFencing,
  });

  if (scheduleEffects) {
    scheduleNewViewEffects({
      headersList,
      link: linkRow,
      viewId,
      documentId,
      isDownloadOnly: documentIsDownloadOnly(document),
      versionNumber: docVersion.versionNumber,
      viewer: {
        id: viewerId,
        email: viewerEmail,
        name: viewerName,
      },
    });
  }

  await trySetAnalyticsProofCookie(analyticsProof);
  if (params.assetToken) {
    await trySetViewAssetCookie(params.assetToken, linkId);
  } else if (viewPayload.viewAssetToken) {
    await trySetViewAssetCookie(viewPayload.viewAssetToken, linkId);
  }
  const anchor = await loadViewSessionAnchor(viewId);
  await trySetViewSessionCookie(
    createViewSessionToken({
      linkId,
      viewId,
      organizationId,
      policyHash: policyHash(linkRow),
      expiresAtSec: anchor?.expiresAtSec,
    }),
    linkId,
    anchor?.maxAgeSec,
  );

  return {
    viewData: {
      ...viewPayload,
      file: viewPayload.file ?? undefined,
      fileType: viewPayload.fileType ?? undefined,
    },
    analyticsProof,
  };
}
