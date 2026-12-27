import "server-only";

import { NextRequest } from "next/server";

import {
  getServerSession,
  rejectCrossSiteRequest,
  withAuth,
} from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import {
  DATAROOM_SESSION_COOKIE,
  getDataroomSession,
  guardViewerLink,
} from "@/features/datarooms/server";
import { linkRequiresEmail } from "@/features/viewer";
import {
  applySessionIdentity,
  authEmailVerify,
  isLinkPreview,
  loadDataroomViewLink,
  parseDataroomViewRequest,
  policyOk,
  previewCookieUserIdFromRequest,
  previewIntentDenied,
  readVft,
  requestClientIp,
  resolveLinkPreviewAuth,
  resolvePreviewCookieAuth,
  runDataroomViewFlow,
  runViewerLinkAuthFlow,
  type AgreementAcceptanceMetadata,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonObjectBody } from "@/lib/api/readJsonObjectBody";
import { requestId } from "@/lib/api/utils";
import { guardDataroomScope, guardSession } from "@/lib/api/viewGuards";

async function handleDataroomViewRequest(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "view-dataroom",
      limit: 60,
      windowSeconds: 60,
      failClosed: true,
    });
    const body = await readJsonObjectBody(request);
    const parsed = parseDataroomViewRequest(body);
    if (!parsed.ok) {
      throw new ApiError({ code: "bad_request", message: parsed.error });
    }

    const {
      linkId,
      dataRoomId,
      userId,
      email: requestEmail,
      password,
      name: requestName,
      preview: previewIntent,
      previewToken,
      code,
      token: bodyToken,
      invite,
    } = parsed.data;

    let email = requestEmail ?? undefined;
    let name = requestName;

    const link = await loadDataroomViewLink(linkId);
    if (!link) {
      throw new ApiError({ code: "not_found", message: "Link not found." });
    }

    guardViewerLink(link);
    const token = readVft(request, linkId, bodyToken);
    guardDataroomScope(link, dataRoomId);

    // A viewer link always belongs to an organization; a row without one is
    // corrupt data. Fail closed instead of asserting at each use site.
    const organizationId = link.organizationId;
    if (!organizationId) {
      throw new ApiError({ code: "not_found", message: "Link not found." });
    }

    const previewDenied = previewIntentDenied({
      request,
      linkId,
      previewIntent,
      previewToken,
    });
    if (previewDenied) return previewDenied;

    const ipAddressValue = requestClientIp(request.headers);

    const sessionIdFromCookie = request.cookies.get(
      DATAROOM_SESSION_COOKIE,
    )?.value;
    let existingSession = null;

    if (sessionIdFromCookie) {
      existingSession = guardSession(
        await getDataroomSession(sessionIdFromCookie),
        {
          clientIp: ipAddressValue,
          requestDataRoomId: dataRoomId,
          organizationId,
          logContext: sessionIdFromCookie,
          logChannel: "view-dataroom",
          expectedLinkId: linkId,
          ipMismatch: "log",
        },
      );
      if (existingSession && !policyOk(existingSession, link)) {
        existingSession = null;
      }
      // Plan loss below Business revokes agreement-gated resumes too
      // (mirrors resolveViewSessions): force the fresh gate, which 403s.
      if (
        existingSession &&
        link.enableAgreement &&
        link.agreementDocumentId &&
        !(await featureAllowed(organizationId, "oneClickNda"))
      ) {
        existingSession = null;
      }
    }

    const hasPreviewCookie =
      previewIntent === true && isLinkPreview(request, linkId);

    // A session that still matches the link policy already passed the gate, so the visit resumes instead of
    // asking for the password or the code. Preview deliberately ignores viewer sessions and their rights.
    const sessionResume =
      existingSession &&
      !code &&
      !bodyToken &&
      !password &&
      !previewToken &&
      !hasPreviewCookie
        ? existingSession
        : null;

    let isEmailVerified = false;
    let plainAuthToken: string | null = null;
    let isTeamMember = false;
    let isPreview = false;
    let previewUserId: string | null = null;
    let agreementAcceptance: AgreementAcceptanceMetadata | null = null;

    const authSession = await getServerSession();
    const requiresEmail = linkRequiresEmail(link);
    const shouldBindSessionEmail =
      requiresEmail ||
      Boolean(requestEmail?.trim()) ||
      Boolean(invite) ||
      Boolean(password) ||
      Boolean(code) ||
      Boolean(bodyToken) ||
      Boolean(sessionResume?.email);

    if (shouldBindSessionEmail) {
      rejectCrossSiteRequest(request);
      const authEmail = authEmailVerify({ session: authSession, email });
      if (authEmail.email) {
        email = authEmail.email;
      }
      isEmailVerified = authEmail.verified;
    }

    if (sessionResume) {
      // The session holds the identity the gate granted earlier and stays
      // authoritative: a resume must not swap in another address.
      email = sessionResume.email ?? email;
      const identity = await applySessionIdentity({
        session: sessionResume,
        organizationId,
        email,
        isEmailVerified,
      });
      isEmailVerified = identity.isEmailVerified;
      name = name?.trim() ? name : (sessionResume.viewerName ?? undefined);
    }

    if (previewToken || previewIntent) {
      const preview = previewToken
        ? await resolveLinkPreviewAuth({
            linkId,
            organizationId,
            previewToken,
            expectedUserId: userId,
            mintViewAssetToken: false,
          })
        : await resolvePreviewCookieAuth({
            linkId,
            organizationId,
            userId: authSession?.user.id,
            dataRoomId: link.dataRoomId ?? dataRoomId,
            previewCookieUserId: previewCookieUserIdFromRequest(
              request,
              linkId,
            ),
            previewCookiePresent: isLinkPreview(request, linkId),
          });
      if (!preview.ok) return preview.response;
      isTeamMember = true;
      isPreview = true;
      isEmailVerified = true;
      previewUserId = preview.userId;
    }

    if (!isTeamMember && !isPreview && !sessionResume) {
      const authResult = await runViewerLinkAuthFlow({
        request,
        link,
        linkId,
        email,
        viewerName: name,
        password,
        code,
        token,
        invite,
        requiresEmail,
        mode: "dataroom",
        sessionHint: existingSession
          ? {
              sessionId: existingSession.sessionId,
              viewerEmail: existingSession.email,
            }
          : undefined,
      });
      if (authResult instanceof Response) return authResult;
      if (authResult.plainAuthToken) plainAuthToken = authResult.plainAuthToken;
      isEmailVerified = authResult.isEmailVerified || isEmailVerified;
      agreementAcceptance = authResult.agreementAcceptance;
    }

    return runDataroomViewFlow({
      request,
      link,
      linkId,
      dataRoomId,
      email,
      name,
      isEmailVerified,
      isPreview,
      isTeamMember,
      previewUserId,
      plainAuthToken,
      shouldBindSessionEmail,
      existingSession,
      authSession,
      agreementAcceptance,
      ipAddressValue,
    });
  } catch (error) {
    console.error("Failed to process dataroom view request:", error);
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(handleDataroomViewRequest, { scope: "public" });
