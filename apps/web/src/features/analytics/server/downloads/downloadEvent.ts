import "server-only";

import { createHash } from "node:crypto";

import { buildAuditRowFromEvent } from "@/features/analytics/server/downloads/buildAuditRow";
import { resolveAuditIpAddress } from "@/features/analytics/server/viewers/resolveAuditIp";
import type {
  DownloadEventActorType,
  DownloadEventChannel,
  DownloadEventDownloadType,
  DownloadEventPayload,
  DownloadEventPhase,
} from "@/features/analytics/shared/downloads/downloadEventTypes";
import { reportBackgroundFailure } from "@/lib/observability/reportBackgroundFailure";
import { isTinybirdAnalyticsEnabled } from "@/lib/tinybird/client";
import { buildDownloadRowsFromEvent } from "@/lib/tinybird/downloadRows";
import { ingestAuditRows } from "@/lib/tinybird/recordAuditLog";
import { ingestDownloadRows } from "@/lib/tinybird/recordDownload";
import { getIPFromRequest } from "@/lib/utils/getIp";

export interface DownloadEventInput {
  organizationId: string;
  dataroomId?: string | null | undefined;
  linkId?: string | null | undefined;
  viewId?: string | null | undefined;
  groupId?: string | null | undefined;
  documentIds: string[];
  documentNames?: Record<string, string | null | undefined> | undefined;
  folderId?: string | null | undefined;
  downloadType: DownloadEventDownloadType;
  versionNumbersByDocument?: Record<string, number> | undefined;
  viewerId?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  actorId: string;
  actorName?: string | null | undefined;
  actorType: DownloadEventActorType;
  verified?: boolean | undefined;
  isInternal?: boolean | undefined;
  channel: DownloadEventChannel;
  phase?: DownloadEventPhase | undefined;
  occurredAt?: Date | undefined;
  jobId?: string | null | undefined;
  idempotencyKey?: string | null | undefined;
  request?: Request | undefined;
}

function downloadRequestContext(request?: Request | undefined): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  if (!request) return { ipAddress: null, userAgent: null };
  return {
    ipAddress:
      resolveAuditIpAddress(
        request.headers,
        getIPFromRequest(request) ?? undefined,
      ) || null,
    userAgent: request.headers.get("user-agent") ?? null,
  };
}

function buildDownloadEventPayload(
  input: DownloadEventInput,
): DownloadEventPayload {
  // A viewer download without a view session cannot be attributed to a visit,
  // so it must never reach analytics. Fail loudly rather than write a '' id.
  if (input.actorType === "VIEWER" && !input.viewId) {
    throw new Error("A viewer download requires a viewId");
  }

  const documentIds = [...new Set(input.documentIds.filter(Boolean))];
  const documentNames: Record<string, string> = {};
  for (const documentId of documentIds) {
    documentNames[documentId] = input.documentNames?.[documentId] ?? "Document";
  }
  const { ipAddress, userAgent } = downloadRequestContext(input.request);

  return {
    organizationId: input.organizationId,
    dataroomId: input.dataroomId ?? null,
    linkId: input.linkId ?? null,
    viewId: input.viewId ?? null,
    groupId: input.groupId ?? null,
    documentIds,
    documentNames,
    folderId: input.folderId ?? null,
    downloadType: input.downloadType,
    versionNumbersByDocument: input.versionNumbersByDocument ?? {},
    viewerId: input.viewerId ?? null,
    viewerName: input.viewerName ?? null,
    viewerEmail: input.viewerEmail ?? null,
    actorId: input.actorId || "anonymous",
    actorName:
      input.actorName || input.viewerName || input.viewerEmail || "Anonymous",
    actorType: input.actorType,
    verified: input.verified === true,
    isInternal: input.isInternal === true,
    channel: input.channel,
    phase: input.phase ?? "completed",
    occurredAt: (input.occurredAt ?? new Date()).toISOString(),
    ipAddress,
    userAgent,
    jobId: input.jobId ?? null,
  };
}

function downloadEventIdempotencyKey(
  payload: DownloadEventPayload,
  suppliedKey?: string | null | undefined,
): string {
  return [
    payload.organizationId,
    payload.channel,
    payload.phase,
    // Key scoped to session + documents so distinct downloads cannot collide; retries of one intent dedupe.
    payload.viewId ?? "",
    suppliedKey || randomId(),
    payload.documentIds.join(","),
  ].join(":");
}

function randomId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function downloadEventId(idempotencyKey: string): string {
  return `dl_${createHash("sha256").update(idempotencyKey).digest("hex")}`;
}

/** Ingest is best-effort so analytics never fails a download. */
export async function emitDownloadEvent(input: DownloadEventInput): Promise<{
  downloadEventId: string;
  idempotencyKey: string;
  payload: DownloadEventPayload;
}> {
  const payload = buildDownloadEventPayload(input);
  const idempotencyKey = downloadEventIdempotencyKey(
    payload,
    input.idempotencyKey,
  );
  const eventId = downloadEventId(idempotencyKey);

  // One event per served download; client acks were removed because they fired before bytes arrived.
  const writes: Promise<void>[] = [];
  let rows: ReturnType<typeof buildDownloadRowsFromEvent> = [];
  try {
    rows = buildDownloadRowsFromEvent(payload, eventId);
  } catch (error) {
    console.error("Failed to build download analytics rows", error);
  }
  if (rows.length > 0) {
    writes.push(
      ingestDownloadRows(rows).catch((error: unknown) => {
        console.error("Failed to record download analytics", error);
      }),
    );
  }
  const auditRow = buildAuditRowFromEvent(payload, eventId);
  writes.push(
    (async () => {
      try {
        if (!isTinybirdAnalyticsEnabled()) {
          if (process.env["NODE_ENV"] === "production") {
            reportBackgroundFailure(
              "download audit skipped: Tinybird disabled",
              new Error("Tinybird ingest token is not configured"),
              {
                organizationId: payload.organizationId,
                downloadEventId: eventId,
              },
            );
          }
          return;
        }
        await ingestAuditRows([auditRow]);
      } catch (error: unknown) {
        console.error("Failed to record download audit", {
          eventIds: [auditRow.id],
          error,
        });
      }
    })(),
  );
  await Promise.all(writes);

  return {
    downloadEventId: eventId,
    idempotencyKey,
    payload,
  };
}
