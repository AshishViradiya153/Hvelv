import "server-only";

import { NextRequest } from "next/server";

import {
  getServerSession,
  rejectCrossSiteRequest,
  withAuth,
} from "@/features/auth/server";
import { guardViewerLink } from "@/features/datarooms/server";
import { isCollectSessionReady, linkRequiresEmail } from "@/features/viewer";
import {
  authEmailVerify,
  handleCollectAuthOnly,
  isLinkPreview,
  loadDocumentViewLink,
  loadLatestDocVersion,
  parseViewRequest,
  previewCookieUserIdFromRequest,
  previewIntentDenied,
  readVft,
  resolveLinkPreviewAuth,
  resolvePreviewCookieAuth,
  resolveViewSessions,
  runDocumentViewFlow,
  runViewerLinkAuthFlow,
  sameEmail,
  type AgreementAcceptanceMetadata,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonObjectBody } from "@/lib/api/readJsonObjectBody";
import { requestId } from "@/lib/api/utils";
import { guardDataroomScope, guardDocId } from "@/lib/api/viewGuards";

async function createView(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "view-session",
      limit: 60,
      windowSeconds: 60,
      failClosed: true,
    });
    const body = await readJsonObjectBody(request);
    const parsed = parseViewRequest(body);
    if (!parsed.ok) {
      throw new ApiError({ code: "bad_request", message: parsed.error });
    }

    const {
      linkId,
      documentId,
      userId,
      dataRoomId: bodyDataRoomId,
      email: requestEmail,
      password,
      name: rawName,
      preview: previewIntent,
      previewToken,
      code,
      token: bodyToken,
      invite,
    } = parsed.data;

    const name = rawName?.trim() || undefined;
    let email = requestEmail ?? undefined;

    const link = await loadDocumentViewLink(linkId);
    if (!link) {
      throw new ApiError({ code: "not_found", message: "Link not found." });
    }

    guardViewerLink(link);
    const token = readVft(request, linkId, bodyToken);
    guardDataroomScope(link, bodyDataRoomId);
    guardDocId(link, documentId);
    const requestDataRoomId =
      link.linkType === "DATAROOM_LINK" && documentId
        ? (bodyDataRoomId ?? link.dataRoomId)
        : bodyDataRoomId;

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

    let isEmailVerified: boolean = false;
    let plainAuthToken: string | null = null;
    let isTeamMember: boolean = false;
    let isPreview: boolean = false;
    let assetToken: string | null = null;
    let agreementAcceptance: AgreementAcceptanceMetadata | null = null;

    const authSession = await getServerSession();
    const requiresEmail = linkRequiresEmail(link);
    const shouldBindSessionEmail =
      requiresEmail ||
      Boolean(requestEmail?.trim()) ||
      Boolean(invite) ||
      Boolean(password) ||
      Boolean(code) ||
      Boolean(bodyToken);

    if (shouldBindSessionEmail) {
      // Binding the dashboard session's verified email is a credential
      // operation: cross-site POSTs must not attach it (login CSRF class).
      rejectCrossSiteRequest(request);
      const authEmail = authEmailVerify({ session: authSession, email });
      if (authEmail.email) {
        email = authEmail.email;
      }
      isEmailVerified = authEmail.verified;
    }

    const sessions = await resolveViewSessions({
      request,
      link,
      linkId,
      documentId,
      requestDataRoomId,
      previewToken,
      shouldBindSessionEmail,
      email,
      isEmailVerified,
    });
    email = sessions.email;
    isEmailVerified = sessions.isEmailVerified;
    const {
      isDataroomDocument,
      existingDataroomSession,
      collectSession,
      clientIp,
    } = sessions;

    if (previewToken || previewIntent) {
      const preview = previewToken
        ? await resolveLinkPreviewAuth({
            linkId,
            organizationId,
            previewToken,
            expectedUserId: userId,
            mintViewAssetToken: true,
          })
        : await resolvePreviewCookieAuth({
            linkId,
            organizationId,
            userId: authSession?.user.id,
            dataRoomId: link.dataRoomId ?? requestDataRoomId,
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
      assetToken = preview.viewAssetToken;
    }

    // A ready session resumes only for the email it owns; a different email
    // must go through the verification gate before rebinding.
    const collectResume =
      collectSession &&
      isCollectSessionReady(collectSession) &&
      (!email?.trim() || sameEmail(email, collectSession.email));
    if (!isTeamMember && !existingDataroomSession && !collectResume) {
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
      });
      if (authResult instanceof Response) return authResult;
      if (authResult.plainAuthToken) plainAuthToken = authResult.plainAuthToken;
      isEmailVerified = authResult.isEmailVerified || isEmailVerified;
      agreementAcceptance = authResult.agreementAcceptance;
    }

    const {
      docVersionId,
      versionNumber,
      docVersion: preloadedDocVersion,
    } = await loadLatestDocVersion(documentId, organizationId);

    if (!documentId) {
      return handleCollectAuthOnly({
        request,
        link,
        linkId,
        email,
        name,
        isEmailVerified,
        isPreview,
        authSession,
        collectSession,
        existingDataroomSession,
        clientIp,
        code,
        bodyToken,
        password,
        previewToken,
        agreementAcceptance,
        plainAuthToken,
      });
    }

    return runDocumentViewFlow({
      request,
      link,
      linkId,
      documentId,
      requestDataRoomId,
      email,
      name,
      isEmailVerified,
      isPreview,
      isTeamMember,
      isDataroomDocument,
      existingDataroomSession,
      authSession,
      agreementAcceptance,
      previewToken,
      plainAuthToken,
      assetToken,
      preloadedDocVersion,
      docVersionId,
      versionNumber,
    });
  } catch (error) {
    console.error("Failed to process view request:", error);
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(createView, { scope: "public" });
