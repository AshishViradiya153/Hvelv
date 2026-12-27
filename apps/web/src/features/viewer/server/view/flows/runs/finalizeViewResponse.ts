import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import {
  createDataroomSession,
  SESSION_TTL_SECONDS,
  setDataroomSessionCookie,
  updateDataroomSession,
  type DataroomSession,
} from "@/features/datarooms/server";
import {
  policyHash,
  requestClientIp,
} from "@/features/viewer/server/session/resolveSession";
import { setVftCookie } from "@/features/viewer/server/utils/tokens/vftCookie";
import {
  setViewAssetCookie,
  verifyViewAssetToken,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  createViewSessionToken,
  loadViewSessionAnchor,
  setViewSessionCookie,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import {
  setAnalyticsProofCookie,
  writeAnalyticsProofCookie,
} from "@/features/viewer/server/utils/tracking/analyticsProof";
import {
  clearVisitCredentials,
  ensurePreviewCookie,
} from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import type { DocumentViewLink } from "@/features/viewer/server/view/links/loads/loadDocumentViewLink";
import type { PreloadedDocVersion } from "@/features/viewer/server/view/links/loads/loadLatestDocVersion";
import { resolveLinkCapabilities } from "@/features/viewer/server/view/links/viewerLinkPolicy";
import {
  buildViewPayload,
  type ViewDocVersion,
} from "@/features/viewer/server/view/viewPayload";
import { proofDocumentId } from "@/features/viewer/shared/utils/display/viewerDisplay.ts";
import { viewBaseUrl } from "@/features/viewer/shared/view/links/loads/buildViewAssetUrl.ts";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { viewerCookieMaxAge } from "@/lib/api/viewerCookie";

export async function finalizeViewResponse(opts: {
  request: NextRequest;
  link: DocumentViewLink;
  linkId: string;
  documentId: string;
  requestDataRoomId: string | null | undefined;
  email: string | undefined;
  name: string | undefined;
  isPreview: boolean;
  isTeamMember: boolean;
  isDataroomDocument: string | false | null | undefined;
  roomSessionViewId: string | null;
  existingDataroomSession: DataroomSession | null;
  previewToken: string | null | undefined;
  plainAuthToken: string | null;
  assetToken: string | null;
  newView: {
    id: string;
  } | null;
  viewer: {
    id: string;
    verified: boolean;
  } | null;
  analyticsProof: string | null;
  canDownloadDocument: boolean;
  preloadedDocVersion: PreloadedDocVersion | null;
  docVersionId: string | null;
}): Promise<NextResponse> {
  const {
    request,
    link,
    linkId,
    documentId,
    requestDataRoomId,
    email,
    name,
    isPreview,
    isTeamMember,
    isDataroomDocument,
    roomSessionViewId,
    existingDataroomSession,
    previewToken,
    plainAuthToken,
    assetToken,
    newView,
    viewer,
    analyticsProof,
    canDownloadDocument,
    preloadedDocVersion,
    docVersionId,
  } = opts;
  const docVersion: ViewDocVersion | null = preloadedDocVersion;
  const dataroomQAResult =
    isDataroomDocument && requestDataRoomId && link.organizationId
      ? await db.query.dataRoom.findFirst({
          columns: { enableQA: true },
          where: {
            id: requestDataRoomId,
            organizationId: link.organizationId,
          },
        })
      : null;
  if (docVersionId && !docVersion) {
    return NextResponse.json(
      { message: "Document version not found." },
      { status: 404 },
    );
  }
  const enableQA = Boolean(
    dataroomQAResult?.enableQA &&
    link.organizationId &&
    (await featureAllowed(link.organizationId, "qa")),
  );
  const allowDownload = isPreview
    ? false
    : isDataroomDocument
      ? canDownloadDocument
      : Boolean(link.allowDownload);
  const capabilities = await resolveLinkCapabilities(
    {
      enableWatermark: link.enableWatermark,
      enableScreenshotProtection: link.enableScreenshotProtection,
      enableScreenFencing: link.enableScreenFencing,
      enableSearch: link.enableSearch,
      allowDownload: link.allowDownload,
    },
    defined(link.organizationId),
  );
  const enableScreenFencing = capabilities.enableScreenFencing;
  // Search reads the document through the asset route, which refuses a
  // preview - so the control must not be offered there either.
  const enableSearch = !isPreview && capabilities.enableSearch;
  const enableScreenshotProtection = capabilities.enableScreenshotProtection;
  const payload = await buildViewPayload({
    link,
    linkId,
    documentId,
    docVersion,
    documentVersionId: docVersionId,
    baseUrl: viewBaseUrl(),
    email,
    viewAssetToken: assetToken,
    isPreview,
    previewToken,
    viewId: newView?.id ?? null,
    viewerId: viewer?.id ?? null,
    hasVerificationToken: Boolean(plainAuthToken),
    isDataroomDocument: Boolean(isDataroomDocument),
    canDownloadDocument,
    enableQA,
    isTeamMember,
    allowDownload,
    enableSearch,
    enableScreenshotProtection,
    enableScreenFencing,
  });
  // Before the custom-fields check so the cookie is set.
  let sessionId: string | null = null;
  if (
    isDataroomDocument &&
    !isPreview &&
    newView &&
    link.organizationId &&
    requestDataRoomId
  ) {
    // Always fetched, not just for watermark: session validation needs it too.
    const clientIp = requestClientIp(request.headers);
    if (existingDataroomSession) {
      // The session points at the room view of this visit. A document view
      // must never replace it, or the room would resume the document.
      const updated = await updateDataroomSession({
        sessionId: existingDataroomSession.sessionId,
        // A deep-linked document can be this visit's room view. Undefined
        // leaves an existing landing-view binding untouched.
        viewId: roomSessionViewId ?? undefined,
        viewerId: viewer?.id,
        viewerName: name,
      });
      if (updated) {
        sessionId = existingDataroomSession.sessionId;
      }
    } else {
      // Bind deep-linked documents to their room view so the next open resumes the visit instead of creating a second.
      sessionId = await createDataroomSession({
        linkId,
        dataRoomId: requestDataRoomId,
        ipAddress: clientIp,
        organizationId: link.organizationId,
        email: email?.trim() || undefined,
        viewerId: viewer?.id,
        viewerName: name,
        viewId: roomSessionViewId ?? undefined,
        policyHash: policyHash(link),
      });
    }
  }
  const response = NextResponse.json(payload);
  const partitioned = isPartitionedEmbedContext(request);
  if (isPreview) {
    clearVisitCredentials(response, linkId, { partitioned });
  }
  if (!isPreview && newView?.id) {
    if (analyticsProof) {
      writeAnalyticsProofCookie(response, analyticsProof, { partitioned });
    } else {
      setAnalyticsProofCookie(
        response,
        {
          linkId,
          viewId: newView.id,
          viewerId: viewer?.id ?? null,
          documentId: proofDocumentId(documentId, link.documentId),
          dataroomId: requestDataRoomId || link.dataRoomId || null,
          groupId: link.groupId ?? null,
          organizationId: link.organizationId,
          versionNumber: docVersion?.versionNumber ?? undefined,
          policyHash: policyHash(link),
        },
        { partitioned },
      );
    }
    const anchor = await loadViewSessionAnchor(newView.id);
    setViewSessionCookie(
      response,
      linkId,
      createViewSessionToken({
        linkId,
        viewId: newView.id,
        organizationId: link.organizationId,
        policyHash: policyHash(link),
        expiresAtSec: anchor?.expiresAtSec,
      }),
      anchor?.maxAgeSec,
      { partitioned },
    );
  }
  if (assetToken) {
    setViewAssetCookie(response, linkId, assetToken, undefined, {
      partitioned,
    });
  }
  if (sessionId) {
    const maxAge = existingDataroomSession
      ? viewerCookieMaxAge(existingDataroomSession)
      : SESSION_TTL_SECONDS;
    setDataroomSessionCookie(response, sessionId, maxAge, { partitioned });
  }
  if (plainAuthToken) {
    setVftCookie(response, linkId, plainAuthToken, { partitioned });
  }
  const previewUserId =
    isPreview && assetToken
      ? (() => {
          const claims = verifyViewAssetToken({
            token: assetToken,
            expectedLinkId: linkId,
          });
          return claims.ok ? claims.payload.userId : undefined;
        })()
      : undefined;
  ensurePreviewCookie(response, request, linkId, isPreview, previewUserId);
  return response;
}
