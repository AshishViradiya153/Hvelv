import "server-only";

import { headers } from "next/headers";
import { waitUntil } from "@vercel/functions";
import { nanoid } from "nanoid";
import { z } from "zod";

import { viewIdFromMeta } from "@/features/analytics/server/utils/analyticsHelpers";
import { resolveAuditIpAddress } from "@/features/analytics/server/viewers/resolveAuditIp";
import {
  ACTOR_TYPES,
  AUDIT_ACTIONS,
  type ActorType,
  type AuditAction,
  type AuditTargetType,
} from "@/features/analytics/shared/audit/auditLogTypes";
import { type AuditMetadata } from "@/features/analytics/shared/audit/auditMeta";
import {
  boundedJsonStringify,
  requestIdFromHeaders,
  scopedAuditEventId,
} from "@/lib/audit/auditEnvelope";
import { reportBackgroundFailure } from "@/lib/observability/reportBackgroundFailure";
import { isTinybirdAnalyticsEnabled, tinybird } from "@/lib/tinybird/client";
import { getIP, getIPFromRequest } from "@/lib/utils/getIp";

const auditLogSchema = z.strictObject({
  id: z.string().min(1).max(256),
  timestamp: z.string().min(1).max(64),
  organizationId: z.string().min(1).max(256),
  dataroomId: z.string().max(256),
  viewId: z.string().max(256).optional(),
  linkId: z.string().max(256).optional(),
  groupId: z.string().max(256).optional(),
  action: z.enum(AUDIT_ACTIONS),
  actorId: z.string().max(256),
  actorType: z.enum(ACTOR_TYPES),
  actorName: z.string().max(512),
  targets: z.string().max(300_000).nullable(),
  ipAddress: z.string().max(64).nullable(),
  userAgent: z.string().max(1_024).nullable(),
  metadata: z.string().max(300_000).nullable(),
});

export type AuditLogRow = z.infer<typeof auditLogSchema>;

const TRUNCATED_PAYLOAD = JSON.stringify({
  auditTruncated: true,
  reason: "payload-too-large",
});

/** Apply the same payload bound to pre-shaped rows (download ingest path). */
function boundDirectRow(row: AuditLogRow): AuditLogRow {
  return {
    ...row,
    targets:
      row.targets && row.targets.length > 300_000
        ? TRUNCATED_PAYLOAD
        : row.targets,
    metadata:
      row.metadata && row.metadata.length > 300_000
        ? TRUNCATED_PAYLOAD
        : row.metadata,
    userAgent: row.userAgent?.slice(0, 1_024) ?? null,
    actorName: row.actorName.slice(0, 512),
  };
}

/** Send already-shaped audit rows straight to Tinybird. */
export function ingestAuditRows(rows: AuditLogRow[]): Promise<void> {
  if (rows.length === 0) return Promise.resolve();
  return recordAuditLogEndpoint(rows.map(boundDirectRow)).then(() => undefined);
}

export interface AuditLogTarget {
  type: AuditTargetType;
  id: string;
  metadata?: AuditMetadata | undefined;
}

export interface RecordAuditLogOptions {
  organizationId: string;
  action: AuditAction;
  actor: {
    id: string;
    name?: string | undefined;
    email?: string | undefined;
    type?: ActorType | undefined;
  };
  dataroomId?: string | undefined;
  linkId?: string | undefined;
  groupId?: string | undefined;
  targets?: AuditLogTarget[] | undefined;
  metadata?: AuditMetadata | undefined;
  req?: Request | undefined;
  eventId?: string | undefined;
  occurredAt?: Date | undefined;
  operationId?: string | undefined;
}

const transformAuditLog = (
  data: RecordAuditLogOptions,
  {
    headersList,
    ipAddress,
  }: { headersList: Headers; ipAddress: string | undefined },
) => {
  const sourceHeaders = data.req?.headers ?? headersList;
  const userAgent = sourceHeaders.get("user-agent");

  const metadata: AuditMetadata = {
    ...(data.metadata && typeof data.metadata === "object"
      ? data.metadata
      : {}),
    ...(data.actor.email && { actorEmail: data.actor.email }),
  };
  const requestId = requestIdFromHeaders(sourceHeaders);
  if (requestId && metadata["requestId"] == null) {
    metadata["requestId"] = requestId;
  }

  const viewId = viewIdFromMeta(metadata) ?? undefined;

  const targets =
    data.targets && data.targets.length > 0
      ? boundedJsonStringify(data.targets)
      : null;
  const metadataPayload =
    Object.keys(metadata).length > 0 ? boundedJsonStringify(metadata) : null;
  if (targets?.truncated || metadataPayload?.truncated) {
    console.warn("[audit-skip] payload truncated to audit bound", {
      action: data.action,
      organizationId: data.organizationId,
    });
  }

  return {
    // A caller event id is a retry key, not an identity: namespace it with
    // what the row actually says so a replayed id cannot suppress a
    // different event at the pipe's `LIMIT 1 BY id`.
    id: data.eventId
      ? scopedAuditEventId(data.eventId, {
          action: data.action,
          organizationId: data.organizationId,
          dataroomId: data.dataroomId,
          actorId: data.actor.id,
          viewId,
          targetIds: data.targets?.map((target) => target.id),
        })
      : `audit_${nanoid()}`,
    timestamp: (data.occurredAt ?? new Date()).toISOString(),
    organizationId: data.organizationId,
    dataroomId: data.dataroomId ?? "",
    ...(viewId && { viewId }),
    ...(data.linkId && { linkId: data.linkId }),
    ...(data.groupId && { groupId: data.groupId }),
    action: data.action,
    actorId: data.actor.id.slice(0, 256),
    actorType: data.actor.type ?? "USER",
    actorName: (data.actor.name || "").slice(0, 512),
    targets: targets?.text ?? "",
    metadata: metadataPayload?.text ?? "",
    ipAddress: resolveAuditIpAddress(sourceHeaders, ipAddress).slice(0, 64),
    userAgent: (userAgent || "").slice(0, 1_024),
  };
};

export const recordAuditLog = async (
  data: RecordAuditLogOptions | RecordAuditLogOptions[],
) => {
  const write = (async () => {
    try {
      let headersList: Headers;
      try {
        headersList = await headers();
      } catch {
        headersList = new Headers();
      }
      const rows = Array.isArray(data) ? data : [data];

      const auditLogs = await Promise.all(
        rows.map(async (entry) => {
          let ipAddress: string | undefined;
          if (entry.req) {
            ipAddress = getIPFromRequest(entry.req) ?? undefined;
          } else {
            try {
              ipAddress = (await getIP()) ?? undefined;
            } catch {
              ipAddress = undefined;
            }
          }
          return transformAuditLog(entry, { headersList, ipAddress });
        }),
      );

      if (!isTinybirdAnalyticsEnabled()) {
        const first = rows[0];
        const context = {
          organizationId: first?.organizationId,
          action: first?.action,
          count: String(rows.length),
        };
        if (process.env["NODE_ENV"] === "production") {
          reportBackgroundFailure(
            "audit ingest skipped: Tinybird disabled",
            new Error("Tinybird ingest token is not configured"),
            context,
          );
        } else {
          console.warn(
            "[audit-skip] Tinybird disabled, audit rows dropped",
            context,
          );
        }
        return;
      }

      const eventIds = auditLogs.map((row) => row.id);
      try {
        await recordAuditLogEndpoint(auditLogs);
      } catch (error) {
        reportBackgroundFailure("record audit log", error, {
          eventIds: eventIds.join(",").slice(0, 512),
          actions: [...new Set(auditLogs.map((row) => row.action))].join(","),
          organizationId: auditLogs[0]?.organizationId,
        });
      }
    } catch (error) {
      reportBackgroundFailure("record audit log", error);
    }
  })();
  try {
    waitUntil(write);
  } catch {
    // Outside a Vercel request scope there is nothing to extend; awaiting
    // callers still settle on `write` below.
  }
  return write;
};

const recordAuditLogEndpoint = tinybird.buildIngestEndpoint({
  retryTransient: true,
  datasource: "audit_logs__v1",
  event: auditLogSchema,
});
