import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@hvelv/db";
import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

import { getServerSession } from "@/features/auth/server/session/core/getSessionServer";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { linkUnavailable } from "@/features/datarooms/server/rooms/archiveGate";
import { policyHash } from "@/features/viewer/server/session/resolveSession";
import {
  createViewAssetToken,
  setViewAssetCookie,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  gateViewPassword,
  passwordFingerprint,
  setViewPasswordCookie,
} from "@/features/viewer/server/utils/tokens/viewPasswordProof";
import {
  readViewSessionToken,
  verifyViewSessionToken,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import { resolvePreviewCookieAuth } from "@/features/viewer/server/view/auth/tokens/resolveLinkPreviewAuth";
import {
  isLinkPreview,
  previewCookieUserIdFromRequest,
} from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import {
  linkEmailAccess,
  linkHasPassword,
} from "@/features/viewer/shared/view/links/access/linkAccess";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { VIEW_ASSET_TTL_SEC } from "@/lib/constants/viewerAsset";
import { queueAccessPolicyAlert } from "@/lib/emails/sendAccessAlert";

const PREVIEW_TTL_SEC = 10 * 60;
const AGREEMENT_TTL_SEC = VIEW_ASSET_TTL_SEC;

const bodySchema = z.object({
  password: z.string().max(256).optional(),
  email: z.string().max(320).optional(),
});

export async function handleMintAccessToken(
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
      bucket: "view-agreement-access-token",
      limit: 20,
      windowSeconds: 60,
      secondaryId: linkId,
      failClosed: true,
    });

    const linkRow = await db.query.Link.findFirst({
      columns: {
        id: true,
        name: true,
        organizationId: true,
        documentId: true,
        isActive: true,
        isArchived: true,
        expiresAt: true,
        domainId: true,
        dataRoomId: true,
        audienceType: true,
        groupId: true,
        enableAgreement: true,
        agreementDocumentId: true,
        password: true,
        emailProtected: true,
        emailAuthenticated: true,
        enableAllowList: true,
        enableDenyList: true,
        allowList: true,
        denyList: true,
      },
      where: { id: linkId },
      with: {
        Domain: { columns: { archived: true, verified: true } },
        dataRoom: { columns: { isArchived: true } },
        ViewerGroup: { columns: { allowForEveryone: true } },
      },
    });

    if (!linkRow?.organizationId) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }

    const link = {
      ...linkRow,
      domain: linkRow.Domain,
      dataRoom: linkRow.dataRoom,
    };

    if (linkUnavailable(link)) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }
    await assertLinkGroupAvailable(link);
    if (!(await featureAllowed(link.organizationId, "oneClickNda"))) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }

    const targetDocumentId =
      link.enableAgreement && link.agreementDocumentId
        ? link.agreementDocumentId
        : null;
    if (!targetDocumentId) {
      throw new ApiError({ code: "not_found", message: "Agreement not found" });
    }

    const agreement = await db.query.document.findFirst({
      columns: { id: true },
      where: {
        id: targetDocumentId,
        organizationId: link.organizationId,
        isAgreement: true,
        isArchived: false,
        status: "active",
        deletedAt: { isNull: true },
      },
      with: {
        DocumentVersions: {
          columns: { id: true },
          where: { isPrimary: true },
          orderBy: { versionNumber: "desc" },
          limit: 1,
        },
      },
    });
    const documentVersionId = agreement?.DocumentVersions[0]?.id;
    if (!agreement || !documentVersionId) {
      throw new ApiError({ code: "not_found", message: "Agreement not found" });
    }
    const policyLink = {
      ...linkRow,
      groupAllowForEveryone: linkRow.ViewerGroup?.allowForEveryone ?? null,
      agreementDocumentVersionId: documentVersionId,
    };

    const raw = await readJsonBody(request);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid agreement access request.",
      });
    }

    const preview =
      isLinkPreview(request, linkId) &&
      (await resolvePreviewCookieAuth({
        linkId,
        organizationId: linkRow.organizationId,
        userId: (await getServerSession())?.user.id,
        dataRoomId: linkRow.dataRoomId,
        previewCookieUserId: previewCookieUserIdFromRequest(request, linkId),
        previewCookiePresent: isLinkPreview(request, linkId),
      }));
    if (preview && !preview.ok) return preview.response;

    let setPasswordCookie = false;
    let sessionViewEmail: string | null = null;
    if (!preview) {
      const sessionToken = readViewSessionToken(request, linkId);
      const session =
        sessionToken &&
        verifyViewSessionToken({
          token: sessionToken,
          expectedLinkId: linkId,
          expectedOrganizationId: linkRow.organizationId,
          expectedPolicyHash: policyHash(policyLink),
        });
      if (session && session.ok) {
        // A live view session already proved its email: mint against that
        // identity, never a freshly claimed one.
        const sessionView = await db.query.View.findFirst({
          columns: { viewerId: true },
          where: { id: session.payload.viewId, linkId },
          with: { Viewer: { columns: { email: true } } },
        });
        sessionViewEmail =
          normalizeEmail(sessionView?.Viewer?.email ?? "") || null;
      }
      if (!session || !session.ok) {
        if (linkHasPassword(link)) {
          const gate = await gateViewPassword({
            request,
            linkId,
            password: parsed.data.password ?? null,
            linkPassword: linkRow.password ?? "",
          });
          if (!gate.ok) {
            return NextResponse.json(
              { message: gate.message, code: gate.code },
              { status: gate.status },
            );
          }
          setPasswordCookie = Boolean(parsed.data.password);
        }
      }
    }

    let viewerEmail: string | null = null;
    let emailProven = false;
    if (!preview) {
      const claimedEmail = normalizeEmail(parsed.data.email ?? "");
      if (sessionViewEmail) {
        if (claimedEmail && claimedEmail !== sessionViewEmail) {
          throw new ApiError({
            code: "forbidden",
            message: "You don't have permission to access this content.",
          });
        }
        viewerEmail = sessionViewEmail;
      } else {
        viewerEmail = claimedEmail;
      }
      if (!viewerEmail) {
        throw new ApiError({
          code: "bad_request",
          message: "Email is required to view the agreement.",
        });
      }
      const access = linkEmailAccess(link, viewerEmail);
      if (!access.allowed) {
        // Same owner alert as the view gate: claimed-email probing of
        // the allow-list must not be silent on this mint path either.
        queueAccessPolicyAlert({
          organizationId: link.organizationId,
          linkId: link.id,
          linkName: link.name || "Untitled Link",
          attemptedEmail: viewerEmail,
          reason:
            access.reason === "denied" ? "BLOCK_LIST_HIT" : "ALLOW_LIST_MISS",
        });
        throw new ApiError({
          code: "forbidden",
          message: "You don't have permission to access this content.",
        });
      }
      // GROUP links admit only verified group identities: a claimed email
      // matching a verified group Viewer may mint (first visit has no
      // session yet — requiring one deadlocks terms -> accept -> gate).
      emailProven = Boolean(sessionViewEmail);
      if (link.audienceType === "GROUP" && link.groupId) {
        const groupViewer = await db.query.Viewer.findFirst({
          columns: { id: true, verified: true },
          where: {
            email: viewerEmail,
            organizationId: link.organizationId,
          },
        });
        if (
          !sessionViewEmail &&
          !policyLink.groupAllowForEveryone &&
          !groupViewer?.verified
        ) {
          throw new ApiError({
            code: "forbidden",
            message: "You don't have permission to access this content.",
          });
        }
        if (
          !(await groupAccessStillValid({
            audienceType: link.audienceType,
            groupId: link.groupId,
            viewerId: groupViewer?.id ?? null,
            organizationId: link.organizationId,
          }))
        ) {
          throw new ApiError({
            code: "forbidden",
            message: "You don't have permission to access this content.",
          });
        }
      }
    }

    const assetToken = createViewAssetToken({
      linkId,
      ...(preview ? { userId: preview.userId } : {}),
      documentId: agreement.id,
      versionId: documentVersionId,
      scope: "agreement",
      viewerEmail,
      emailVerified: preview ? true : emailProven,
      policyHash: policyHash(policyLink),
      ttlSeconds: AGREEMENT_TTL_SEC,
    });

    const response = NextResponse.json({
      assetToken,
      expiresIn: AGREEMENT_TTL_SEC,
    });
    setViewAssetCookie(response, linkId, assetToken, AGREEMENT_TTL_SEC, {
      partitioned: isPartitionedEmbedContext(request),
      scope: "agreement",
    });
    if (setPasswordCookie) {
      setViewPasswordCookie(response, {
        linkId,
        ttlSeconds: PREVIEW_TTL_SEC,
        passwordFingerprint: passwordFingerprint(linkRow.password),
        partitioned: isPartitionedEmbedContext(request),
      });
    }
    return response;
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
