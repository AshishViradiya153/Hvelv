import "server-only";

import type { AuditAction } from "@/features/analytics/shared/audit/auditLogTypes";
import type { DownloadEventPayload } from "@/features/analytics/shared/downloads/downloadEventTypes";
import type { AuditLogRow } from "@/lib/tinybird/recordAuditLog";

function auditActionForDownload(payload: DownloadEventPayload): AuditAction {
  switch (payload.channel) {
    case "dataroom":
      return "DATAROOM_DOCUMENT_DOWNLOADED";
    case "zip":
      return "DOWNLOAD_DOWNLOADED";
    case "api":
    case "document_link":
    case "library":
    default:
      return "DOCUMENT_DOWNLOADED";
  }
}

export function buildAuditRowFromEvent(
  payload: DownloadEventPayload,
  eventId: string,
): AuditLogRow {
  const metadata: Record<string, unknown> = {
    viewId: payload.viewId ?? "",
    linkId: payload.linkId ?? "",
    groupId: payload.groupId ?? "",
    channel: payload.channel,
    phase: payload.phase,
    count: payload.documentIds.length,
    downloadType: payload.downloadType,
    downloadEventId: eventId,
    ...(payload.jobId ? { jobId: payload.jobId } : {}),
    ...(payload.viewerEmail ? { actorEmail: payload.viewerEmail } : {}),
  };

  return {
    id: eventId.replace(/^dl_/, "audit_"),
    timestamp: payload.occurredAt,
    organizationId: payload.organizationId,
    dataroomId: payload.dataroomId ?? "",
    viewId: payload.viewId ?? "",
    linkId: payload.linkId ?? "",
    groupId: payload.groupId ?? "",
    action: auditActionForDownload(payload),
    actorId: payload.actorId,
    actorType: payload.actorType,
    actorName: payload.actorName,
    targets: JSON.stringify(
      payload.documentIds.map((documentId) => ({
        type: "document",
        id: documentId,
        metadata: {
          name: payload.documentNames[documentId] ?? "Document",
        },
      })),
    ),
    ipAddress: payload.ipAddress ?? "",
    userAgent: payload.userAgent ?? "",
    metadata: JSON.stringify(metadata),
  };
}
