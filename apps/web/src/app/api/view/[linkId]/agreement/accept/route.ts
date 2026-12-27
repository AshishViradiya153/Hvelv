import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

import { agreementPageReadinessError } from "@/features/agreements/shared";
import { withAuth } from "@/features/auth/server";
import {
  AGREEMENT_ACCEPT_TTL_SEC,
  authorizeAssetRequest,
  clearAcceptanceCookie,
  createAcceptanceToken,
  setAcceptanceCookie,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z
    .string()
    .trim()
    .min(1)
    .max(254)
    .refine((v) => normalizeEmail(v) !== null, "Enter a valid email address."),
});

async function handleAcceptAgreement(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!linkId) {
      return handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: "Agreement not found",
        }),
      );
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-agreement-accept",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
      failClosed: true,
    });

    const parsed = bodySchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      return handleAndReturnError(
        new ApiError({
          status: 400,
          code: "bad_request",
          message:
            "Name and a valid email are required to accept the agreement.",
        }),
      );
    }

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: "agreement",
      allowAgreementToken: true,
      requireAgreementToken: true,
      allowPreview: false,
    });
    if (!authorized.ok) return authorized.response;
    if (
      !authorized.viewerEmail ||
      normalizeEmail(parsed.data.email) !== authorized.viewerEmail
    ) {
      return handleAndReturnError(
        new ApiError({
          status: 403,
          code: "forbidden",
          message:
            "The agreement email does not match the verified access token.",
        }),
      );
    }

    const doc = authorized.doc;
    if (!doc) {
      return handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: "Agreement not found",
        }),
      );
    }
    // No blind acceptance while the current version is still processing or
    // terminally unreadable: consent must bind to a version the viewer could
    // actually read. Same predicate as attachment and the viewer gate.
    const readinessError = agreementPageReadinessError(
      doc.version,
      await serverMsgTranslator(),
    );
    if (readinessError) {
      return handleAndReturnError(
        new ApiError({
          status: 409,
          code: "conflict",
          message: readinessError,
        }),
      );
    }

    const token = createAcceptanceToken({
      linkId,
      agreementDocumentId: doc.document.id,
      documentVersionId: doc.version.id,
      viewerEmail: parsed.data.email,
      viewerName: parsed.data.name,
    });
    const response = NextResponse.json({
      accepted: true,
      expiresIn: AGREEMENT_ACCEPT_TTL_SEC,
    });
    setAcceptanceCookie(response, token, linkId, undefined, {
      partitioned: isPartitionedEmbedContext(request),
    });
    return response;
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

async function handleRevokeAgreement(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!linkId) {
      return handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: "Agreement not found",
        }),
      );
    }
    await enforcePublicRateLimit({
      request,
      bucket: "view-agreement-revoke",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
      failClosed: true,
    });

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: "agreement",
      allowAgreementToken: true,
      requireAgreementToken: true,
      allowPreview: false,
    });
    if (!authorized.ok) return authorized.response;

    const response = NextResponse.json({ revoked: true });
    clearAcceptanceCookie(response, linkId, {
      partitioned: isPartitionedEmbedContext(request),
    });
    return response;
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(handleAcceptAgreement, { scope: "public" });
export const DELETE = withAuth(handleRevokeAgreement, { scope: "public" });
