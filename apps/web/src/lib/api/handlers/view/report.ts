import "server-only";

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { msg } from "@lingui/core/macro";

import { db } from "@hvelv/db";
import { REPORT_EMAIL } from "@hvelv/emails/lib/emailConstants";
import ViewerReportEmail from "@hvelv/emails/templates/viewerReport";
import { SOURCE_LOCALE } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { guardViewerLink } from "@/features/datarooms/server/rooms/archiveGate";
import {
  loadLinkPolicy,
  policyHash,
} from "@/features/viewer/server/session/resolveSession";
import {
  readAnalyticsFromRequest,
  verifyAnalyticsProof,
} from "@/features/viewer/server/utils/tracking/analyticsProof";
import {
  isReportOrgAuthorized,
  isReportViewAuthorized,
} from "@/features/viewer/shared/report/reportAuthorization";
import {
  URGENT_REASONS,
  VIEWER_REPORT_REASON_LABELS,
  viewerReportBodySchema,
} from "@/features/viewer/shared/report/reportSchema";
import { ApiError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { emailI18n } from "@/lib/emails/i18n";
import { isEmailEnabled, sendEmail } from "@/lib/emails/sender";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";
import { getIPFromRequest } from "@/lib/utils/getIp";

type RouteParams = { linkId: string };

export async function handleViewerReport(
  request: NextRequest,
  routeContext?: { params?: Promise<RouteParams> | undefined },
) {
  const { linkId } = (await routeContext?.params) ?? {};
  if (!linkId) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }

  await enforcePublicRateLimit({
    request,
    bucket: "viewer-report",
    limit: 5,
    windowSeconds: 60 * 60,
    secondaryId: linkId,
  });

  const body = viewerReportBodySchema(await serverMsgTranslator()).parse(
    await readJsonBody(request),
  );
  const cookieProof = readAnalyticsFromRequest(request, linkId);
  const bodyProof = body.proof ? verifyAnalyticsProof(body.proof) : null;
  const proof =
    bodyProof?.ok && bodyProof.payload.viewId === body.viewId
      ? bodyProof.payload
      : (cookieProof ?? null);
  if (!isReportViewAuthorized(proof, linkId, body.viewId)) {
    throw new ApiError({
      code: "unauthorized",
      message: "Report could not be verified",
    });
  }

  const link = await db.query.Link.findFirst({
    where: { id: linkId },
    columns: {
      id: true,
      name: true,
      organizationId: true,
      documentId: true,
      dataRoomId: true,
      isActive: true,
      isArchived: true,
      expiresAt: true,
      domainId: true,
    },
    with: {
      Domain: { columns: { archived: true, verified: true } },
      dataRoom: { columns: { isArchived: true } },
    },
  });
  if (!link?.organizationId) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  // Reports follow link liveness like every other viewer action.
  guardViewerLink({
    isActive: link.isActive,
    isArchived: link.isArchived,
    expiresAt: link.expiresAt,
    domainId: link.domainId,
    domain: link.Domain,
    dataRoomId: link.dataRoomId,
    dataRoom: link.dataRoom,
  });
  if (body.viewId && !isReportOrgAuthorized(proof, link.organizationId)) {
    throw new ApiError({
      code: "unauthorized",
      message: "Report could not be verified",
    });
  }
  // Proof must be current: a policy change (password rotation, audience
  // move) revokes proofs minted under the old policy, as for analytics.
  // Hashless proofs are rejected at verify time, so always compare.
  const currentPolicy = await loadLinkPolicy(linkId, link.organizationId);
  if (
    !currentPolicy ||
    !secureEqual(proof.policyHash, policyHash(currentPolicy))
  ) {
    throw new ApiError({
      code: "unauthorized",
      message: "Report could not be verified",
    });
  }

  const viewColumns = {
    id: true,
    viewerId: true,
    viewerEmail: true,
    documentId: true,
    dataRoomId: true,
  } as const;

  const [organization, view] = await Promise.all([
    db.query.Organization.findFirst({
      where: { id: link.organizationId },
      columns: { name: true },
    }),
    body.viewId && proof.viewId === body.viewId
      ? db.query.View.findFirst({
          where: { id: proof.viewId, linkId },
          columns: viewColumns,
        })
      : Promise.resolve(null),
  ]);

  const linkName = link.name?.trim() || "Untitled link";
  const viewerEmail = view?.viewerEmail ?? undefined;
  const reportId = `rep_${randomUUID()}`;
  const submittedAt = new Date().toISOString();
  const urgent = URGENT_REASONS.includes(body.reason);

  if (!isEmailEnabled()) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[viewer-report] email is disabled; report was not sent", {
        reportId,
        linkId,
        reason: body.reason,
      });
      return NextResponse.json({ ok: true, reportId }, { status: 202 });
    }
    throw new ApiError({
      code: "service_unavailable",
      message:
        "Reporting is temporarily unavailable. Please email report@hvelv.io.",
    });
  }

  try {
    const i18n = await emailI18n(SOURCE_LOCALE);
    const translate = msgTr(i18n);
    const reasonLabel = translate(VIEWER_REPORT_REASON_LABELS[body.reason]);
    const shortLinkName = linkName.slice(0, 80);
    const subject =
      (urgent ? "[URGENT] " : "") +
      translate(msg`[Viewer report] ${reasonLabel} — ${shortLinkName}`);
    await sendEmail({
      to: REPORT_EMAIL,
      fromLocalPart: "reports",
      replyTo: viewerEmail,
      subject,
      react: ViewerReportEmail({
        i18n,
        reportId,
        reasonLabel,
        message: body.message,
        viewerEmail,
        viewerId: view?.viewerId ?? undefined,
        organizationName: organization?.name.trim() || "Unknown organization",
        organizationId: link.organizationId,
        linkName,
        linkId,
        viewId: view?.id,
        documentId: view?.documentId ?? link.documentId ?? undefined,
        dataroomId: view?.dataRoomId ?? link.dataRoomId ?? undefined,
        pagePath: body.pagePath,
        submittedAt,
        ipAddress: getIPFromRequest(request) ?? undefined,
        userAgent: request.headers.get("user-agent") ?? undefined,
      }),
      timeoutMs: 10_000,
      idempotencyKey: reportId,
    });
  } catch (error) {
    console.error("[viewer-report] delivery failed", {
      reportId,
      linkId,
      organizationId: link.organizationId,
      requestId: requestId(request.headers),
      error,
    });
    throw new ApiError({
      code: "service_unavailable",
      message:
        "Report could not be sent. Please email report@hvelv.io instead.",
    });
  }

  return NextResponse.json({ ok: true, reportId }, { status: 202 });
}
