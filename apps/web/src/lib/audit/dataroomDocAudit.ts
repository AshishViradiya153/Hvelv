import "server-only";

import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import type { DataroomAuditAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { emitAudit } from "@/lib/audit/emitAudit";
import { reportBackgroundFailure } from "@/lib/observability/reportBackgroundFailure";

type AuditDocUser = { id: string; name: string; email: string };

type DocAudit = Extract<
  DataroomAuditAction,
  "DATAROOM_DOCUMENT_DOWNLOADED" | "DATAROOM_DOCUMENT_VIEWED"
>;

export function shouldAuditView(
  rangeHeader: string | null | undefined,
): boolean {
  const range = rangeHeader?.trim();
  if (!range) {
    return true;
  }

  return /^bytes=0-/i.test(range);
}

export function auditDoc(params: {
  dataroomId?: string | undefined;
  organizationId: string;
  user: AuditDocUser;
  action: DocAudit;
  document: { id: string; name: string };
  version: { contentType: string | null };
  req: Request;
  /** Trash-inspection previews keep the document's placements trashed. */
  allowTrashedPlacement?: boolean | undefined;
}): void {
  const dataroomId = params.dataroomId?.trim();
  if (!dataroomId) {
    console.warn("[audit-skip] document audit: missing dataroom", {
      action: params.action,
      organizationId: params.organizationId,
      documentId: params.document.id,
    });
    return;
  }

  // Capture action time now, before the async room/placement checks below
  // defer the actual emit; the event timestamp must be when it happened.
  const occurredAt = new Date();

  const snapshotHeaders = new Headers(params.req.headers);
  const snapshotReq = new Request(params.req.url, {
    method: params.req.method,
    headers: snapshotHeaders,
  });

  const write = (async () => {
    const room = await db.query.dataRoom.findFirst({
      columns: { id: true },
      where: { id: dataroomId, organizationId: params.organizationId },
    });
    if (!room) {
      console.warn("[audit-skip] document audit: room not found in org", {
        action: params.action,
        organizationId: params.organizationId,
        dataroomId,
        documentId: params.document.id,
      });
      return;
    }

    const placement = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        documentId: params.document.id,
        dataRoomId: room.id,
        spaceType: "DATAROOM",
        ...(params.allowTrashedPlacement ? {} : { status: "active" as const }),
      },
    });
    if (!placement) {
      console.warn("[audit-skip] document audit: no matching room placement", {
        action: params.action,
        organizationId: params.organizationId,
        dataroomId: room.id,
        documentId: params.document.id,
      });
      return;
    }

    return emitAudit(
      {
        organizationId: params.organizationId,
        dataroomId: room.id,
        action: params.action,
        occurredAt,
        actor: {
          id: params.user.id,
          name: params.user.name || params.user.email,
          email: params.user.email,
        },
        targets: [
          {
            type: "document",
            id: params.document.id,
            metadata: {
              name: params.document.name,
              contentType: params.version.contentType,
            },
          },
        ],
        req: snapshotReq,
      },
      "Dataroom document",
    );
  })().catch((error: unknown) => {
    reportBackgroundFailure(`audit log ${params.action}`, error, {
      organizationId: params.organizationId,
      dataroomId,
      documentId: params.document.id,
    });
  });
  waitUntil(write);
}
