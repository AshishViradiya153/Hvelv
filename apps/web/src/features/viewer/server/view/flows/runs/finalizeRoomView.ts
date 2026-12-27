import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  createDataroomSession,
  SESSION_TTL_SECONDS,
  setDataroomSessionCookie,
  updateDataroomSession,
  type DataroomPreview,
  type DataroomView,
} from "@/features/datarooms/server";
import { policyHash } from "@/features/viewer/server/session/resolveSession";
import { setVftCookie } from "@/features/viewer/server/utils/tokens/vftCookie";
import {
  createViewAssetToken,
  setViewAssetCookie,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  createViewSessionToken,
  loadViewSessionAnchor,
  setViewSessionCookie,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { setAnalyticsProofCookie } from "@/features/viewer/server/utils/tracking/analyticsProof";
import {
  clearVisitCredentials,
  ensurePreviewCookie,
} from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import type { DataroomViewLink } from "@/features/viewer/server/view/links/loads/loadDataroomViewLink";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { viewerCookieMaxAge } from "@/lib/api/viewerCookie";

type ExistingSession = {
  sessionId: string;
  expiresAt: string | Date;
  email?: string | null | undefined;
} | null;

export async function finalizeRoomView(opts: {
  request: NextRequest;
  link: DataroomViewLink;
  linkId: string;
  dataRoomId: string;
  email: string | undefined;
  name: string | undefined;
  effectiveEmail: string | null;
  isPreview: boolean;
  isTeamMember: boolean;
  previewUserId: string | null;
  plainAuthToken: string | null;
  ipAddressValue: string;
  existingSession: ExistingSession;
  viewer: { id: string } | null;
  dataroomView: { id: string } | null;
  previewData: DataroomPreview | null;
}): Promise<NextResponse> {
  const {
    request,
    link,
    linkId,
    dataRoomId,
    email,
    name,
    effectiveEmail,
    isPreview,
    isTeamMember,
    previewUserId,
    plainAuthToken,
    ipAddressValue,
    existingSession,
    viewer,
    dataroomView,
    previewData,
  } = opts;

  let sessionId: string | null = null;
  if (!isPreview && dataroomView && link.organizationId) {
    if (existingSession) {
      const updated = await updateDataroomSession({
        sessionId: existingSession.sessionId,
        viewId: dataroomView.id,
        viewerId: viewer?.id,
        viewerName: name,
      });
      if (updated) {
        sessionId = existingSession.sessionId;
      }
    } else {
      sessionId = await createDataroomSession({
        linkId,
        dataRoomId,
        ipAddress: ipAddressValue,
        organizationId: link.organizationId,
        email: effectiveEmail || email || undefined,
        viewerId: viewer?.id,
        viewerName: name,
        viewId: dataroomView.id,
        policyHash: policyHash(link),
      });
    }
  }

  const view: DataroomView = {
    message: "View recorded",
    viewId: dataroomView?.id || undefined,
    dataroomViewId: dataroomView?.id || undefined,
    isPreview: isPreview ? true : undefined,
    verificationToken: plainAuthToken ? true : undefined,
    viewerId: !isPreview && viewer?.id ? viewer.id : undefined,
    sessionId: sessionId || existingSession?.sessionId || undefined,
    viewerEmail: effectiveEmail || existingSession?.email || email || undefined,
    // Room tokens are session-wide by design (no document/version binding):
    // per-request assertViewDocAccess still gates every byte, and doc-bound
    // remints bind on first document open.
    viewAssetToken: dataroomView?.id
      ? createViewAssetToken({
          linkId,
          viewId: dataroomView.id,
          policyHash: policyHash(link),
        })
      : isPreview && previewUserId
        ? createViewAssetToken({
            linkId,
            userId: previewUserId,
            policyHash: policyHash(link),
          })
        : undefined,
    ...(isTeamMember && { isTeamMember: true }),
    ...(previewData ? { previewData } : {}),
  };

  const response = NextResponse.json(view);
  const partitioned = isPartitionedEmbedContext(request);

  if (isPreview) {
    clearVisitCredentials(response, linkId, { partitioned });
  }

  if (!isPreview && dataroomView?.id) {
    setAnalyticsProofCookie(
      response,
      {
        linkId,
        viewId: dataroomView.id,
        viewerId: viewer?.id ?? null,
        dataroomId: link.dataRoomId ?? null,
        groupId: link.groupId ?? null,
        organizationId: link.organizationId,
        policyHash: policyHash(link),
      },
      { partitioned },
    );
    const anchor = await loadViewSessionAnchor(dataroomView.id);
    setViewSessionCookie(
      response,
      linkId,
      createViewSessionToken({
        linkId,
        viewId: dataroomView.id,
        organizationId: link.organizationId,
        policyHash: policyHash(link),
        expiresAtSec: anchor?.expiresAtSec,
      }),
      anchor?.maxAgeSec,
      { partitioned },
    );
  }

  if (view.viewAssetToken) {
    setViewAssetCookie(response, linkId, view.viewAssetToken, undefined, {
      partitioned,
    });
  }

  if (sessionId) {
    const maxAge = existingSession
      ? viewerCookieMaxAge(existingSession)
      : SESSION_TTL_SECONDS;
    setDataroomSessionCookie(response, sessionId, maxAge, { partitioned });
  }

  if (plainAuthToken) {
    setVftCookie(response, linkId, plainAuthToken, { partitioned });
  }

  ensurePreviewCookie(
    response,
    request,
    linkId,
    isPreview,
    previewUserId ?? undefined,
  );

  return response;
}
