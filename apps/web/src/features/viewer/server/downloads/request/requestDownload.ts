import "server-only";

import { count, db, eq, inArray } from "@hvelv/db";
import type { BulkDownloadArchiveStatus } from "@hvelv/db/enums";
import { BulkDownloadArchive } from "@hvelv/db/schema";

import { queueZipDownloadJob } from "@/features/viewer/server/downloads/bulk/queueZipJob";
import { recordDownloadAudit } from "@/features/viewer/server/downloads/notify/downloadAudit";
import type { DownloadScopeType } from "@/features/viewer/server/downloads/scope";
import {
  buildDedupeKey,
  hashDownloadManifest,
  hashWatermark,
  type DownloadManifest,
} from "@/features/viewer/server/downloads/zip/manifest";
import {
  dedupeRequesterScope,
  isReusableJob,
} from "@/features/viewer/server/downloads/zip/reuse";
import {
  resolveFreshExpiries,
  resolveViewerExpiries,
} from "@/features/viewer/server/downloads/zip/ttl";
import { unwatermarkableItems } from "@/features/viewer/server/downloads/zip/watermarkable";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import type { BulkZipFile } from "@/lib/storage/bulkZip";
import {
  normalizeZipPathOrEmpty,
  planZipEntryNames,
} from "@/lib/storage/zipPath";
import type { BulkDownloadZipWatermark } from "@/lib/trigger/bulkDownloadZip.task";
import type { triggerRegionFromOrg } from "@/lib/trigger/utils/status";

import { isScopeAlive } from "./canAccessDownload";
import {
  assertExportSelectionNonEmpty,
  assertZipItemCount,
  MAX_CONCURRENT_VIEWER_ZIP_JOBS,
} from "./limits";

export async function requestDownload(opts: {
  organizationId: string;
  requesterType: "USER" | "VIEWER";
  requestedBy: string;
  requesterName?: string | null | undefined;
  scopeType: DownloadScopeType;
  scopeId: string;
  dataroomId?: string | null | undefined;
  linkId?: string | null | undefined;
  viewId?: string | null | undefined;
  linkExpiresAt?: Date | null | undefined;
  exportTitle: string;
  zipFileName: string;
  manifest: DownloadManifest;
  items: BulkZipFile[];
  watermark: BulkDownloadZipWatermark;
  emailTo?: string | null | undefined;
  /** Verified actor email for audit attribution; defaults to emailTo.
   *  Viewer callers pass the session-proven email (never the claimed
   *  delivery address) so audit rows cannot be forged via notifyEmail. */
  actorEmail?: string | null | undefined;
  emailOptIn?: boolean | undefined;
  documentIds?: string[] | undefined;
  orgMetadataSource: Parameters<typeof triggerRegionFromOrg>[0];
  req?: Request | undefined;
}): Promise<{
  jobId: string;
  reused: boolean;
  status: BulkDownloadArchiveStatus;
}> {
  if (opts.requesterType === "VIEWER") {
    if (!opts.linkId || !opts.viewId) {
      throw new ApiError({
        code: "bad_request",
        message: "Viewer exports require linkId and viewId",
      });
    }
  }

  // Placeholders ride the manifest for the worker. Canonical sort keeps the
  // stored manifest stable across equivalent requests.
  const manifest: DownloadManifest = (() => {
    const directories = [
      ...new Set(
        [
          ...(opts.manifest.directories ?? []),
          ...opts.items
            .filter((item) => item.isDirectory)
            .map((item) => item.zipPath),
        ]
          .map(normalizeZipPathOrEmpty)
          .filter((dir) => dir.length > 0),
      ),
    ];
    const items = [...opts.manifest.items].sort(
      (a, b) =>
        a.relativePath.localeCompare(b.relativePath) ||
        a.versionId.localeCompare(b.versionId) ||
        a.documentId.localeCompare(b.documentId) ||
        (a.sourceNodeId ?? "").localeCompare(b.sourceNodeId ?? ""),
    );
    // Persist the exact member names (directories included): the worker
    // appends the manifest verbatim, so a later rebuild cannot re-suffix a
    // different file when an item drops out or the order changes.
    const names = planZipEntryNames([
      ...directories.map((dir) => ({ path: `${dir}/` })),
      ...items.map((item) => ({
        path: normalizeZipPathOrEmpty(item.relativePath) || "file",
        stableKey: [
          item.versionId,
          item.documentId,
          item.sourceNodeId ?? "",
        ].join("|"),
      })),
    ]);
    return {
      ...opts.manifest,
      items: items.map((item, index) => ({
        ...item,
        relativePath: names[directories.length + index] ?? item.relativePath,
      })),
      ...(directories.length > 0
        ? {
            directories: names
              .slice(0, directories.length)
              .map((name) => name.replace(/\/$/, "")),
          }
        : {}),
    };
  })();

  const manifestHash = hashDownloadManifest(manifest);
  const watermarkHash = hashWatermark(
    opts.watermark.enabled ? opts.watermark : { enabled: false },
  );
  const requesterScope = dedupeRequesterScope({
    requesterType: opts.requesterType,
    requestedBy: opts.requestedBy,
    linkId: opts.linkId,
    viewId: opts.viewId,
  });
  const dedupeKey = buildDedupeKey({
    organizationId: opts.organizationId,
    scopeType: opts.scopeType,
    scopeId: opts.scopeId,
    manifestHash,
    watermarkHash,
    requesterScope,
  });
  assertExportSelectionNonEmpty(opts.manifest.items.length, opts.items.length);
  assertZipItemCount(opts.manifest.items.length);

  // Fail at request time, not after a 30-minute build: the worker refuses to
  // ship unwatermarked files when the link requires watermarking.
  if (opts.watermark.enabled) {
    const blocked = unwatermarkableItems(opts.items);
    if (blocked.length > 0) {
      const sample = blocked
        .slice(0, 3)
        .map((item) => item.zipPath ?? item.type)
        .join(", ");
      throw new ApiError({
        code: "unprocessable_entity",
        message: `This export contains ${blocked.length} file(s) that cannot be watermarked (${sample}). Remove them from the selection, or ask the link owner to change the watermark settings.`,
      });
    }
  }

  const emailOptIn = opts.emailOptIn !== false;
  const actorType = opts.requesterType;

  const liveJob = await findReusableJob({
    organizationId: opts.organizationId,
    dedupeKey,
    requesterType: opts.requesterType,
    linkId: opts.linkId ?? null,
    viewId: opts.viewId ?? null,
  });
  if (liveJob) {
    // The queued message reflects this request's opt-in, so the reused job
    // must carry it too (it kept the first requester's choice).
    await db
      .update(BulkDownloadArchive)
      .set({
        emailTo: opts.emailTo ?? null,
        emailOptIn,
        updatedAt: new Date(),
      })
      .where(
        andAll(
          eq(BulkDownloadArchive.id, liveJob.id),
          inArray(BulkDownloadArchive.status, ["QUEUED", "RUNNING"]),
        ),
      )
      .catch(() => undefined);
    await recordDownloadAudit({
      organizationId: opts.organizationId,
      dataroomId: opts.dataroomId,
      jobId: liveJob.id,
      action: "DOWNLOAD_REQUESTED",
      actor: {
        id: opts.requestedBy,
        name: opts.requesterName,
        email: opts.actorEmail ?? opts.emailTo,
        type: actorType,
      },
      documentIds: opts.documentIds,
      fileCount: opts.manifest.items.length,
      exportTitle: opts.exportTitle,
      scopeType: opts.scopeType,
      linkId: opts.linkId,
      viewId: opts.viewId,
      detail: { reused: true },
      // The stable job+action id would dedupe this against the original
      // request, so the reuse record needs its own id.
      eventId: `dlzip_${liveJob.id}_requested_${Date.now()}`,
      req: opts.req,
    });
    return { jobId: liveJob.id, reused: true, status: liveJob.status };
  }

  // Per-org concurrency bound for viewer ZIPs: dedupe is per-view, so a
  // fresh-view loop would otherwise queue unbounded jobs. Check-then-
  // queue races can overshoot slightly under parallel bursts only.
  if (opts.requesterType === "VIEWER") {
    const [activeRow] = await db
      .select({ value: count() })
      .from(BulkDownloadArchive)
      .where(
        andAll(
          eq(BulkDownloadArchive.organizationId, opts.organizationId),
          eq(BulkDownloadArchive.requesterType, "VIEWER"),
          inArray(BulkDownloadArchive.status, [
            "QUEUED",
            "RUNNING",
            "CANCELLING",
          ]),
        ),
      );
    if ((activeRow?.value ?? 0) >= MAX_CONCURRENT_VIEWER_ZIP_JOBS) {
      throw new ApiError({
        code: "rate_limit_exceeded",
        message: "Too many downloads in progress. Please try again shortly.",
        headers: { "Retry-After": "30" },
      });
    }
  }

  const { artifactExpiresAt, accessExpiresAt } =
    opts.requesterType === "VIEWER"
      ? resolveViewerExpiries(opts.linkExpiresAt)
      : resolveFreshExpiries();

  const { jobId, reused, status } = await queueZipDownloadJob({
    organizationId: opts.organizationId,
    requesterType: opts.requesterType,
    requestedBy: opts.requestedBy,
    linkId: opts.linkId,
    viewId: opts.viewId,
    dataroomId: opts.dataroomId,
    scopeType: opts.scopeType,
    scopeId: opts.scopeId,
    exportTitle: opts.exportTitle,
    zipFileName: opts.zipFileName,
    manifestJson: manifest,
    manifestHash,
    dedupeKey,
    watermarkJson: opts.watermark,
    fileCount: opts.manifest.items.length,
    totalItems: opts.manifest.items.length,
    artifactExpiresAt,
    accessExpiresAt,
    emailTo: opts.emailTo ?? null,
    emailOptIn,
    watermark: opts.watermark,
    orgMetadataSource: opts.orgMetadataSource,
  });

  await recordDownloadAudit({
    organizationId: opts.organizationId,
    dataroomId: opts.dataroomId,
    jobId,
    action: "DOWNLOAD_REQUESTED",
    actor: {
      id: opts.requestedBy,
      name: opts.requesterName,
      email: opts.actorEmail ?? opts.emailTo,
      type: actorType,
    },
    documentIds: opts.documentIds,
    fileCount: opts.manifest.items.length,
    exportTitle: opts.exportTitle,
    scopeType: opts.scopeType,
    linkId: opts.linkId,
    viewId: opts.viewId,
    ...(reused ? { detail: { reused: true } } : {}),
    req: opts.req,
  });

  return { jobId, reused: reused === true, status };
}

async function findReusableJob(args: {
  organizationId: string;
  dedupeKey: string;
  requesterType: "USER" | "VIEWER";
  linkId: string | null;
  viewId: string | null;
}): Promise<{
  id: string;
  status: BulkDownloadArchiveStatus;
  emailTo: string | null;
  artifactExpiresAt: Date | null;
  accessExpiresAt: Date | null;
  createdAt: Date;
} | null> {
  const now = new Date();
  const candidates = await db.query.BulkDownloadArchive.findMany({
    columns: {
      id: true,
      organizationId: true,
      status: true,
      dataroomId: true,
      scopeType: true,
      scopeId: true,
      requestedBy: true,
      requesterType: true,
      linkId: true,
      viewId: true,
      emailTo: true,
      artifactExpiresAt: true,
      accessExpiresAt: true,
      createdAt: true,
      updatedAt: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, args.organizationId),
          eq(t.dedupeKey, args.dedupeKey),
          inArray(t.status, ["QUEUED", "RUNNING", "COMPLETED"]),
        ),
    },
    orderBy: { createdAt: "desc", id: "desc" },
    limit: 5,
  });

  for (const c of candidates) {
    if (args.requesterType === "VIEWER") {
      if (
        c.requesterType !== "VIEWER" ||
        c.linkId !== args.linkId ||
        c.viewId !== args.viewId
      ) {
        continue;
      }
    } else if (c.requesterType === "VIEWER") {
      continue;
    }
    if (!isReusableJob(c, now)) continue;
    if (!(await isScopeAlive(c))) continue;
    return {
      id: c.id,
      status: c.status,
      emailTo: c.emailTo,
      artifactExpiresAt: c.artifactExpiresAt,
      accessExpiresAt: c.accessExpiresAt,
      createdAt: c.createdAt,
    };
  }
  return null;
}
