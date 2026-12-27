import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { policyHash } from "@/features/viewer/server/session/resolveSession";
import {
  readViewSessionToken,
  verifyViewSessionToken,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { loadAvailableAssetLink } from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

function unauthorized(): ApiError {
  return new ApiError({
    code: "unauthorized",
    message: "Invalid or expired view session.",
  });
}

/** Poll conversion status without re-running the view flow (avoids a second View row). */
export async function handleProcessingStatus(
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
      bucket: "view-processing-status",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const availability = await loadAvailableAssetLink(linkId);
    if (!availability.ok) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }
    const { organizationId, link } = availability;

    // Same oneClickNda plan gate as asset minting: no status poll for agreement links on lapsed plans.
    const agreementAttached = Boolean(
      link.enableAgreement && link.agreementDocumentId,
    );
    if (
      agreementAttached &&
      !(await featureAllowed(organizationId, "oneClickNda"))
    ) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }

    const session = readViewSessionToken(request, linkId);
    if (!session) throw unauthorized();
    const verified = verifyViewSessionToken({
      token: session,
      expectedLinkId: linkId,
      expectedOrganizationId: organizationId,
      expectedPolicyHash: policyHash(link),
    });
    if (!verified.ok) throw unauthorized();

    const view = await db.query.View.findFirst({
      columns: { id: true, documentId: true },
      where: { id: verified.payload.viewId, linkId, isArchived: false },
    });
    if (!view) throw unauthorized();

    const documentId = view.documentId ?? link.documentId;
    if (!documentId) {
      return NextResponse.json({ status: "failed" });
    }

    const version = await db.query.DocumentVersion.findFirst({
      columns: {
        hasPages: true,
        pageCount: true,
        processingStatus: true,
      },
      where: { documentId },
      orderBy: { isPrimary: "desc", versionNumber: "desc" },
    });

    if (!version) {
      return NextResponse.json({ status: "failed" });
    }

    // Null page count is "unknown", not zero: hasPages is authoritative.
    const ready = version.hasPages && version.pageCount !== 0;
    if (ready) {
      return NextResponse.json({ status: "ready" });
    }

    return NextResponse.json({
      status: version.processingStatus === "FAILED" ? "failed" : "processing",
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
