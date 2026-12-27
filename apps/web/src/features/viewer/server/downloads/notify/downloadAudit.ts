import "server-only";

import { createHash, randomUUID } from "node:crypto";

import type { ActorType, DataroomAuditAction } from "@/features/analytics";
import { reportBackgroundFailure } from "@/lib/observability/reportBackgroundFailure";
import {
  recordAuditLog,
  type RecordAuditLogOptions,
} from "@/lib/tinybird/recordAuditLog";

type DownloadAuditAction = Extract<DataroomAuditAction, `DOWNLOAD_${string}`>;

type DownloadAuditActor = {
  id: string;
  name?: string | null | undefined;
  email?: string | null | undefined;
  type?: ActorType | undefined;
};

export type DownloadAuditInput = {
  organizationId: string;
  dataroomId?: string | null | undefined;
  eventId?: string | undefined;
  jobId: string;
  action: DownloadAuditAction;
  actor: DownloadAuditActor;
  documentIds?: string[] | undefined;
  fileCount?: number | undefined;
  exportTitle?: string | null | undefined;
  scopeType?: string | null | undefined;
  linkId?: string | null | undefined;
  viewId?: string | null | undefined;
  detail?: Record<string, string | number | boolean | null> | undefined;
  req?: Request | undefined;
};

function buildDownloadAudit(args: DownloadAuditInput): RecordAuditLogOptions {
  const fileCount = args.fileCount ?? args.documentIds?.length ?? 0;
  const documentIds = args.documentIds ?? [];
  const actorType = args.actor.type ?? "USER";
  const metadata: Record<string, unknown> = {
    jobId: args.jobId,
    count: fileCount,
    documentIds,
    ...(args.scopeType ? { scopeType: args.scopeType } : {}),
    ...(args.linkId ? { linkId: args.linkId } : {}),
    ...(args.viewId ? { viewId: args.viewId } : {}),
    ...(actorType !== "SYSTEM" ? { requesterType: actorType } : {}),
    ...args.detail,
  };

  return {
    organizationId: args.organizationId,
    dataroomId: args.dataroomId ?? undefined,
    // Stable per job+action so Trigger retries dedupe at the pipe's LIMIT 1
    // BY id - except downloads, where every mint is a distinct event and a
    // stable id would keep only the first one.
    eventId:
      args.eventId ??
      (args.action === "DOWNLOAD_DOWNLOADED"
        ? `dlzip_${args.jobId}_${randomUUID()}`
        : `dlzip_${createHash("sha256").update(`${args.jobId}:${args.action}`).digest("hex")}`),
    linkId: args.linkId ?? undefined,
    action: args.action,
    actor: {
      id: args.actor.id,
      name: args.actor.name ?? args.actor.email ?? args.actor.id,
      email: args.actor.email ?? undefined,
      type: actorType,
    },
    targets: [
      {
        type: "bulkDownload",
        id: args.jobId,
        metadata: {
          name: args.exportTitle ?? args.jobId.slice(0, 8),
          fileCount,
          documentIds,
        },
      },
    ],
    metadata,
    req: args.req,
  };
}

export async function recordDownloadAudit(
  args: DownloadAuditInput,
): Promise<void> {
  try {
    await recordAuditLog(buildDownloadAudit(args));
  } catch (err) {
    reportBackgroundFailure(`download audit ${args.action}`, err, {
      organizationId: args.organizationId,
      jobId: args.jobId,
    });
  }
}
