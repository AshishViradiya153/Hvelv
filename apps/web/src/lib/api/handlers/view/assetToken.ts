import "server-only";

import { NextRequest } from "next/server";
import { z } from "zod";

import { db } from "@hvelv/db";

import { getServerSession } from "@/features/auth/server/session/core/getSessionServer";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { loadDocEnforcementFlags } from "@/features/sharing/server/permissions/nodePermWrite";
import { policyHash } from "@/features/viewer/server/session/resolveSession";
import {
  createViewAssetToken,
  extractViewAssetToken,
  setViewAssetCookie,
  verifyViewAssetToken,
  VIEW_ASSET_TTL_SEC,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  clearViewSessionCookie,
  readViewSessionToken,
  verifyViewSessionToken,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { loadAvailableAssetLink } from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { resolvePreviewCookieAuth } from "@/features/viewer/server/view/auth/tokens/resolveLinkPreviewAuth";
import {
  isLinkPreview,
  previewCookieUserIdFromRequest,
  syncPreviewCookie,
} from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { tryBootstrapViewSession } from "@/lib/api/handlers/view/viewSessionBootstrap";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { noStoreJson } from "@/lib/api/noStoreJson";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";

const bodySchema = z.object({
  assetToken: z.string().min(1).optional(),
  documentId: z.string().min(1).optional(),
});

function mintResponse(
  linkId: string,
  viewId: string,
  documentId: string | null,
  versionId: string | null,
  policyHashForLink: string,
  versionChanged = false,
  partitioned = false,
) {
  const next = createViewAssetToken({
    linkId,
    viewId,
    documentId,
    versionId,
    policyHash: policyHashForLink,
  });
  const response = noStoreJson({
    assetToken: next,
    expiresIn: VIEW_ASSET_TTL_SEC,
    versionChanged,
    versionId,
  });
  setViewAssetCookie(response, linkId, next, undefined, { partitioned });
  // A real visit supersedes a stale preview cookie on a shared browser.
  syncPreviewCookie(response, linkId, false);
  return response;
}

export async function handleRemintAssetToken(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!linkId) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-asset-token",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
      failClosed: true,
    });

    const availability = await loadAvailableAssetLink(linkId);
    if (!availability.ok) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }
    const { organizationId, link } = availability;

    // Plan loss below Business fails agreement-gated remints closed too
    // (mirrors authorizeAssetRequest): no fresh tokens for gated links.
    const agreementAttached = Boolean(
      link.enableAgreement && link.agreementDocumentId,
    );
    if (
      agreementAttached &&
      !(await featureAllowed(organizationId, "oneClickNda"))
    ) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }

    let body: z.infer<typeof bodySchema> = {};
    try {
      const raw = await readJsonBody(request);
      const parsed = bodySchema.safeParse(raw);
      if (parsed.success) body = parsed.data;
    } catch {
      body = {};
    }

    const bodyClaims = body.assetToken
      ? verifyViewAssetToken({
          token: body.assetToken,
          expectedLinkId: linkId,
        })
      : null;
    // A real view-scoped token always wins: a stale preview cookie must not
    // downgrade an open-link SSR visit into preview asset rights.
    const bodyIsPreviewToken = Boolean(
      bodyClaims?.ok && bodyClaims.payload.userId && !bodyClaims.payload.viewId,
    );

    // A preview has no visit, so it has no view session to extend.
    if (
      isLinkPreview(request, linkId) &&
      (!bodyClaims?.ok || bodyIsPreviewToken)
    ) {
      const session = await getServerSession();
      const preview = await resolvePreviewCookieAuth({
        linkId,
        organizationId,
        userId: session?.user.id,
        dataRoomId: link.dataRoomId,
        previewCookieUserId: previewCookieUserIdFromRequest(request, linkId),
        previewCookiePresent: isLinkPreview(request, linkId),
      });
      if (!preview.ok) return preview.response;
      if (!preview.viewAssetToken) {
        throw new ApiError({ code: "unauthorized", message: "Unauthorized" });
      }
      const previewClaims = verifyViewAssetToken({
        token: preview.viewAssetToken,
        expectedLinkId: linkId,
      });
      const previewVersionId = previewClaims.ok
        ? (previewClaims.payload.versionId ?? null)
        : null;
      const oldVersionId = bodyClaims?.ok
        ? (bodyClaims.payload.versionId ?? null)
        : null;
      const response = noStoreJson({
        assetToken: preview.viewAssetToken,
        expiresIn: VIEW_ASSET_TTL_SEC,
        versionChanged: Boolean(
          oldVersionId && previewVersionId && oldVersionId !== previewVersionId,
        ),
        versionId: previewVersionId,
      });
      setViewAssetCookie(response, linkId, preview.viewAssetToken, undefined, {
        partitioned: isPartitionedEmbedContext(request),
      });
      return response;
    }

    const bootstrapped = await tryBootstrapViewSession({
      request,
      linkId,
      link,
      organizationId,
      body,
    });
    if (bootstrapped) return bootstrapped;

    // View-scoped remints require a valid view session: a leaked asset
    // token must not stay renewable past password/policy rotation.
    const session = readViewSessionToken(request, linkId);
    if (!session) {
      throw new ApiError({
        code: "unauthorized",
        message: "Invalid or expired asset session.",
      });
    }
    const verifiedSession = verifyViewSessionToken({
      token: session,
      expectedLinkId: linkId,
      expectedOrganizationId: organizationId,
      expectedPolicyHash: policyHash(link),
    });
    if (!verifiedSession.ok) {
      const response = handleAndReturnError(
        new ApiError({
          code: "unauthorized",
          message:
            verifiedSession.reason === "policy_changed"
              ? "This link's access changed. Sign in again."
              : "Invalid or expired asset session.",
        }),
        undefined,
        { requestId: requestId(request.headers) },
      );
      if (verifiedSession.reason === "policy_changed") {
        clearViewSessionCookie(response, linkId, {
          partitioned: isPartitionedEmbedContext(request),
        });
      }
      return response;
    }
    const viewId = verifiedSession.payload.viewId;

    const view = await db.query.View.findFirst({
      columns: { id: true, documentId: true, viewerId: true },
      where: { id: viewId, linkId, isArchived: false },
    });
    if (!view) {
      throw new ApiError({
        code: "unauthorized",
        message: "Invalid or expired asset session.",
      });
    }
    const stillAllowed = await groupAccessStillValid({
      audienceType: link.audienceType,
      groupId: link.groupId,
      viewerId: view.viewerId,
      organizationId,
    });
    if (!stillAllowed) {
      throw new ApiError({
        code: "forbidden",
        message: "You don't have permission to access this content.",
      });
    }

    const sessionDocumentId = view.documentId ?? link.documentId;
    const requestedDocumentId = body.documentId ?? sessionDocumentId;
    if (sessionDocumentId && requestedDocumentId !== sessionDocumentId) {
      throw new ApiError({
        code: "forbidden",
        message: "Document is not part of this view session",
      });
    }

    // Room-view sessions: requested doc must be placed AND viewable
    // through this link — never mint tokens for hidden documents.
    if (requestedDocumentId) {
      const docRow = await db.query.document.findFirst({
        columns: {
          id: true,
          downloadOnly: true,
          isArchived: true,
          status: true,
          deletedAt: true,
        },
        where: { id: requestedDocumentId, organizationId },
      });
      if (
        !docRow ||
        docRow.isArchived ||
        docRow.status !== "active" ||
        docRow.deletedAt !== null
      ) {
        throw new ApiError({
          code: "not_found",
          message: "Document not found",
        });
      }
      if (!sessionDocumentId && link.dataRoomId) {
        const enforcement = await loadDocEnforcementFlags(db, {
          dataRoomId: link.dataRoomId,
          documentId: requestedDocumentId,
          linkId: link.id,
          audienceType: link.audienceType,
          groupId: link.audienceType === "GROUP" ? link.groupId : null,
          linkAllowDownload: link.allowDownload ?? false,
          downloadOnly: docRow.downloadOnly,
          isPreview: false,
          organizationId,
          viewerId: view.viewerId,
        });
        if (!enforcement.placed || !enforcement.effective.canView) {
          throw new ApiError({
            code: "forbidden",
            message: "Document is not part of this view session",
          });
        }
      }
    }

    const primaryVersion = requestedDocumentId
      ? await db.query.DocumentVersion.findFirst({
          columns: { id: true },
          where: { documentId: requestedDocumentId, isPrimary: true },
        })
      : null;
    if (requestedDocumentId && !primaryVersion) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }
    const cookieToken = extractViewAssetToken(request, linkId);
    const cookieClaims = cookieToken
      ? verifyViewAssetToken({
          token: cookieToken,
          expectedLinkId: linkId,
        })
      : null;
    const oldVersionId = bodyClaims?.ok
      ? (bodyClaims.payload.versionId ?? null)
      : cookieClaims?.ok
        ? (cookieClaims.payload.versionId ?? null)
        : null;
    return mintResponse(
      linkId,
      view.id,
      requestedDocumentId ?? null,
      primaryVersion?.id ?? null,
      policyHash(link),
      // First binding of a versionless room/preview token to a document
      // also counts as changed: the payload may predate a restore.
      Boolean(
        primaryVersion?.id &&
        (!oldVersionId || oldVersionId !== primaryVersion.id),
      ),
      isPartitionedEmbedContext(request),
    );
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
