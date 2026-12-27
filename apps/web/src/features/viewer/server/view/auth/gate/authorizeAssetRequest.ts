import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { db, sql } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import { guardViewerLink } from "@/features/datarooms/server";
import { getViewDoc, type ViewDoc } from "@/features/documents/server";
import { policyHash } from "@/features/viewer/server/session/resolveSession";
import {
  extractViewAssetToken,
  verifyViewAssetToken,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import {
  assertViewDocAccess,
  linkAssetSelect,
  resolveAgreementAccess,
  resolveViewDocId,
  type ViewDocAccess,
  type ViewSession,
} from "@/features/viewer/server/view/auth/gate/viewDocumentAccess";
import { isLinkPreview } from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import {
  authViewAssetTokens,
  type ViewAssetAuth,
} from "@/lib/api/viewAssetAuth";

const assetLinkSelect = {
  ...linkAssetSelect,
  name: true,
  isActive: true,
  enableWatermark: true,
  watermarkConfigJson: true,
  enableSearch: true,
  enableAgreement: true,
  agreementDocumentId: true,
} as const;

export type AssetLink = Awaited<ReturnType<typeof loadAssetLink>>;

async function loadAssetLink(linkId: string) {
  const row = await db.query.Link.findFirst({
    columns: assetLinkSelect,
    where: { id: linkId },
    with: {
      dataRoom: { columns: { isArchived: true } },
      Domain: { columns: { archived: true, verified: true } },
      watermarkConfig: { columns: { watermarkConfig: true } },
      document_agreementDocumentId: {
        columns: { id: true },
        with: {
          DocumentVersions: {
            columns: { id: true },
            where: { isPrimary: true },
            orderBy: { versionNumber: "desc" },
            limit: 1,
          },
        },
      },
      ViewerGroup: {
        columns: { allowForEveryone: true },
      },
    },
  });

  if (!row) return null;

  return {
    ...row,
    domain: row.Domain,
    dataRoom: row.dataRoom,
    groupAllowForEveryone: row.ViewerGroup?.allowForEveryone ?? null,
    agreementDocumentVersionId:
      row.document_agreementDocumentId?.DocumentVersions[0]?.id ?? null,
  };
}

type AssetDocument = "view" | "agreement" | null;

export type AuthorizeAssetOptions = {
  request: NextRequest;
  linkId: string;
  document?: AssetDocument | undefined;
  documentIdParam?: string | null | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  expectedViewId?: string | null | undefined;
  allowAgreementToken?: boolean | undefined;
  requireAgreementToken?: boolean | undefined;
  allowPreview?: boolean | undefined;
  allowDownloadOnly?: boolean | undefined;
};

type AssetAuthorization = {
  ok: true;
  auth: ViewAssetAuth;
  assetDocumentId: string | null;
  assetVersionId: string | null;
  link: NonNullable<AssetLink>;
  organizationId: string;
  documentId: string | null;
  doc: ViewDoc | null;
  access: ViewDocAccess | null;
  view: ViewSession | null;
  viewId: string | null;
  viewerEmail: string | null;
  /** Proven identity for forensic watermarks (never a claimed email). */
  watermarkEmail: string | null;
};

export type AssetAuth =
  ({ ok: true } & AssetAuthorization) | { ok: false; response: NextResponse };

/** The shared envelope: `{ error: { code, message } }`. */
function deny(message: string, status = 404): NextResponse {
  return handleAndReturnError(
    new ApiError({
      code:
        status === 401
          ? "unauthorized"
          : status === 403
            ? "forbidden"
            : "not_found",
      message,
    }),
  );
}

function notFound(): NextResponse {
  return deny("Link not found");
}

/** Distinct 401 so clients refresh the whole payload instead of retrying stale bytes. */
function staleVersion(): NextResponse {
  return handleAndReturnError(
    new ApiError({
      code: "unauthorized",
      message: "Document version changed",
      headers: { "X-View-Asset-Version": "stale" },
    }),
  );
}

function resolveAgreementDocumentId(
  link: NonNullable<AssetLink>,
): string | null {
  if (link.enableAgreement && link.agreementDocumentId) {
    return link.agreementDocumentId;
  }
  return null;
}

export async function loadAvailableAssetLink(
  linkId: string,
): Promise<
  | { ok: true; link: NonNullable<AssetLink>; organizationId: string }
  | { ok: false; response: NextResponse }
> {
  const link = await loadAssetLink(linkId);
  if (!link?.organizationId) return { ok: false, response: notFound() };
  // No audit here: per-poll emits would flood the log; session-entry
  // denials are audited once in viewerAuthGate.
  if (!link.isActive) {
    return { ok: false, response: notFound() };
  }

  try {
    guardViewerLink(link);
    await assertLinkGroupAvailable(link);
  } catch (error) {
    return { ok: false, response: handleAndReturnError(error) };
  }

  return { ok: true, link, organizationId: link.organizationId };
}

export async function authorizeAssetRequest(
  params: AuthorizeAssetOptions,
): Promise<AssetAuth> {
  try {
    return await decideAssetAuthorization(params);
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, response: handleAndReturnError(error) };
    }
    throw error;
  }
}

async function decideAssetAuthorization(
  params: AuthorizeAssetOptions,
): Promise<AssetAuth> {
  const {
    request,
    linkId,
    document = "view",
    documentIdParam,
    assetToken,
    previewToken,
    expectedViewId,
    allowAgreementToken = false,
    requireAgreementToken = false,
    allowPreview = true,
    allowDownloadOnly = false,
  } = params;

  const availability = await loadAvailableAssetLink(linkId);
  if (!availability.ok) return availability;
  const { link, organizationId } = availability;

  // Attached agreement: every surface fails closed on plan loss — including
  // document:null routes (QA/custom-fields), not only fresh gate submissions
  // and remints.
  const attachedAgreementDocumentId = resolveAgreementDocumentId(link);
  if (
    (document === "agreement" || attachedAgreementDocumentId) &&
    !(await featureAllowed(organizationId, "oneClickNda"))
  ) {
    return { ok: false, response: notFound() };
  }

  const credential =
    assetToken ??
    extractViewAssetToken(
      request,
      linkId,
      allowAgreementToken ? "agreement" : undefined,
    );

  const auth = await authViewAssetTokens({
    linkId,
    organizationId,
    assetToken: credential,
    previewToken,
    expectedViewId,
    expectedPolicyHash: policyHash(link),
    allowAgreementToken,
  });
  if (!auth.ok) return auth;

  const claims = credential
    ? verifyViewAssetToken({ token: credential, expectedLinkId: linkId })
    : null;
  const assetDocumentId = claims?.ok
    ? (claims.payload.documentId ?? null)
    : null;

  // Preview assets need the live preview session; agreement grants differ.
  const isAgreementToken = Boolean(
    claims?.ok && claims.payload.scope === "agreement",
  );
  const isPolicyBoundToken = Boolean(
    claims?.ok &&
    (isAgreementToken || claims.payload.viewId || claims.payload.policyHash),
  );
  if (requireAgreementToken && !isAgreementToken) {
    return { ok: false, response: deny("Unauthorized", 401) };
  }
  if (
    claims?.ok &&
    isPolicyBoundToken &&
    claims.payload.policyHash !== policyHash(link)
  ) {
    return { ok: false, response: deny("Unauthorized", 401) };
  }
  if (!auth.isPreview && link.audienceType === "GROUP") {
    let viewerId = auth.view?.viewerId ?? null;
    const credentialEmail = claims?.ok ? claims.payload.viewerEmail : null;
    if (!viewerId && credentialEmail) {
      const viewer = await db.query.Viewer.findFirst({
        columns: { id: true },
        where: {
          organizationId,
          RAW: (t) => sql`lower(${t.email}) = ${credentialEmail}`,
        },
      });
      viewerId = viewer?.id ?? null;
    }
    if (
      !(await groupAccessStillValid({
        audienceType: link.audienceType,
        groupId: link.groupId,
        viewerId,
        organizationId,
      }))
    ) {
      return {
        ok: false,
        response: deny(
          "You don't have permission to access this content.",
          403,
        ),
      };
    }
  }
  if (
    auth.isPreview &&
    !isAgreementToken &&
    !previewToken &&
    !isLinkPreview(request, linkId)
  ) {
    return { ok: false, response: deny("Preview session expired", 401) };
  }
  const assetVersionId = claims?.ok ? (claims.payload.versionId ?? null) : null;

  if (assetDocumentId && !auth.view && !isAgreementToken && !auth.isPreview) {
    return { ok: false, response: deny("Unauthorized", 401) };
  }

  if (auth.isPreview && !allowPreview) {
    return {
      ok: false,
      response: deny("Not available in preview", 403),
    };
  }

  if (auth.isPreview && document === "view" && expectedViewId) {
    return { ok: false, response: deny("Unauthorized", 401) };
  }

  let documentId: string | null = null;
  if (document === "view") {
    documentId = resolveViewDocId({
      link,
      queryDocId:
        documentIdParam !== undefined
          ? documentIdParam
          : request.nextUrl.searchParams.get("documentId"),
      view: auth.view,
    });
  } else if (document) {
    documentId = resolveAgreementDocumentId(link);
    if (!documentId) return { ok: false, response: notFound() };
  }

  let doc: ViewDoc | null = null;
  let access: ViewDocAccess | null = null;

  if (documentId) {
    if (assetDocumentId && assetDocumentId !== documentId) {
      return { ok: false, response: deny("Unauthorized", 401) };
    }

    doc = await getViewDoc({ documentId, organizationId });

    // Intentional: a replaced document mints a new primary version, so stale asset tokens must not serve the
    // superseded bytes. 401 signals the client remint loop to fetch a fresh token (current primary) and retry.
    if (assetVersionId && assetVersionId !== doc.version.id) {
      return { ok: false, response: staleVersion() };
    }

    if (document === "view") {
      access = await assertViewDocAccess({
        link,
        documentId,
        isPreview: auth.isPreview,
        downloadOnly: doc.downloadOnly,
        sourceLinkId: doc.document.sourceLinkId,
        uploadedByViewerId: doc.document.uploadedByViewerId,
        viewerId: auth.view?.verified ? (auth.view.viewerId ?? null) : null,
      });
      if (!allowDownloadOnly && doc.downloadOnly && !doc.document.isAgreement) {
        return {
          ok: false,
          response: deny("This document is download-only", 403),
        };
      }
    } else {
      const isAgreement = documentId === link.agreementDocumentId;
      if (
        !isAgreement ||
        !doc.document.isAgreement ||
        doc.document.isArchived
      ) {
        return { ok: false, response: notFound() };
      }
      access = await resolveAgreementAccess({
        link,
        documentId,
        isPreview: auth.isPreview,
        downloadOnly: doc.downloadOnly,
      });
    }
  }

  // Envelope email stays the token's bound email (accept matches it);
  // watermark identity is stricter — proven emails only, never claimed.
  const claimedEmail = claims?.ok ? (claims.payload.viewerEmail ?? null) : null;
  let watermarkEmail =
    claims?.ok &&
    (claims.payload.emailVerified === true || Boolean(claims.payload.viewId))
      ? claimedEmail
      : null;
  if (
    !watermarkEmail &&
    link.enableWatermark &&
    auth.view?.verified &&
    auth.view.viewerId
  ) {
    const viewer = await db.query.Viewer.findFirst({
      columns: { email: true },
      where: { id: auth.view.viewerId, organizationId },
    });
    watermarkEmail = viewer?.email ?? null;
  }
  const viewerEmail = claimedEmail ?? watermarkEmail;

  return {
    ok: true,
    auth,
    assetDocumentId,
    assetVersionId,
    link,
    organizationId,
    documentId,
    doc,
    access,
    view: auth.view,
    viewId: auth.viewId,
    viewerEmail,
    watermarkEmail,
  };
}
