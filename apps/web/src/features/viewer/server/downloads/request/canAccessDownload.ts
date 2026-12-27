import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";

import "server-only";

import { db, type BulkDownloadArchiveStatus } from "@hvelv/db";

import type { DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import type { TargetFields } from "@/lib/storage/storageTarget";

type DownloadJobStatus = BulkDownloadArchiveStatus;
export type DownloadRow = {
  id: string;
  organizationId: string;
  status: DownloadJobStatus;
  requestedBy: string | null;
  requesterType: string | null;
  dataroomId: string | null;
  /** Text column: writers use DownloadScopeType, readers must tolerate more. */
  scopeType: string | null;
  scopeId: string | null;
  linkId: string | null;
  viewId: string | null;
  zipKey: string | null;
  zipFileName: string | null;
  exportTitle: string | null;
  fileCount: number | null;
  processedItems: number | null;
  totalItems: number | null;
  progressPct: number | null;
  artifactExpiresAt: Date | null;
  accessExpiresAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  errorMessage: string | null;
  failureCode: string | null;
  downloadCount: number | null;
  emailTo?: string | null | undefined;
  emailOptIn?: boolean | null | undefined;
} & TargetFields;
// The permission matrix is dependency-free; re-exported here because every
// download door already imports this module.
export { hasDownloadPermission } from "./downloadPermission";

const listColumns = {
  id: true,
  organizationId: true,
  status: true,
  requestedBy: true,
  requesterType: true,
  dataroomId: true,
  scopeType: true,
  scopeId: true,
  linkId: true,
  viewId: true,
  zipKey: true,
  bucket: true,
  region: true,
  provider: true,
  endpoint: true,
  credentialId: true,
  keyPrefix: true,
  forcePathStyle: true,
  zipFileName: true,
  exportTitle: true,
  fileCount: true,
  processedItems: true,
  totalItems: true,
  progressPct: true,
  artifactExpiresAt: true,
  accessExpiresAt: true,
  revokedAt: true,
  createdAt: true,
  errorMessage: true,
  failureCode: true,
  downloadCount: true,
  emailTo: true,
  emailOptIn: true,
} as const;
export async function loadDownloadRow(
  jobId: string,
  organizationId: string,
): Promise<DownloadRow | null> {
  const row = await db.query.BulkDownloadArchive.findFirst({
    where: { id: jobId, organizationId },
    columns: listColumns,
  });
  // listColumns is the projection of DownloadRow: no cast, so a missing
  // column becomes a type error instead of an undefined at runtime.
  return row ?? null;
}
export async function loadDownloadManifest(
  jobId: string,
  organizationId: string,
): Promise<DownloadManifest | null> {
  const row = await db.query.BulkDownloadArchive.findFirst({
    columns: { manifestJson: true },
    where: { id: jobId, organizationId },
  });
  return row?.manifestJson ?? null;
}
export async function loadDownloadWatermark(
  jobId: string,
  organizationId: string,
): Promise<unknown> {
  const row = await db.query.BulkDownloadArchive.findFirst({
    columns: { watermarkJson: true },
    where: { id: jobId, organizationId },
  });
  return row?.watermarkJson ?? null;
}
export type AccessDecision =
  | {
      ok: true;
      row: DownloadRow;
    }
  | {
      ok: false;
      /** `unavailable` is transient: the source may still exist, so callers must be able to retry. */
      code: "not_found" | "forbidden" | "gone" | "not_ready" | "unavailable";
      message: string;
    };
function baseAccessGate(
  row: DownloadRow | null,
  organizationId: string,
): AccessDecision | null {
  if (!row || row.organizationId !== organizationId) {
    return { ok: false, code: "not_found", message: "Download not found" };
  }
  if (row.status === "REVOKED" || row.revokedAt) {
    return { ok: false, code: "gone", message: "This download was revoked" };
  }
  if (row.status === "EXPIRED") {
    return { ok: false, code: "gone", message: "This download has expired" };
  }
  if (row.status === "CANCELLED" || row.status === "CANCELLING") {
    return { ok: false, code: "gone", message: "This download was cancelled" };
  }
  if (row.status === "FAILED") {
    // `errorMessage` is internal (worker/queue detail) and this gate also
    // answers public viewers; callers read `failureCode` for specifics.
    return { ok: false, code: "gone", message: "This download failed" };
  }
  if (row.status !== "COMPLETED") {
    return {
      ok: false,
      code: "not_ready",
      message: "Download is still preparing",
    };
  }
  const now = new Date();
  const artifactExpiry = row.artifactExpiresAt ?? row.accessExpiresAt;
  const accessExpiry = row.accessExpiresAt ?? artifactExpiry;
  if (
    !artifactExpiry ||
    !accessExpiry ||
    now >= artifactExpiry ||
    now >= accessExpiry
  ) {
    return { ok: false, code: "gone", message: "This download has expired" };
  }
  return null;
}
/** The HTTP error for a refused download, the same on team and viewer routes. */
export function accessDecisionError(
  decision: Extract<AccessDecision, { ok: false }>,
): ApiError {
  const code =
    decision.code === "not_found"
      ? "not_found"
      : decision.code === "forbidden"
        ? "forbidden"
        : decision.code === "unavailable"
          ? "service_unavailable"
          : decision.code === "gone"
            ? "gone"
            : // only `not_ready` remains
              "conflict";
  return new ApiError({ code, message: decision.message });
}

/** Team fetch: org membership + scope alive. Excludes VIEWER jobs. */
export async function canAccessDownload(args: {
  row: DownloadRow | null;
  organizationId: string;
}): Promise<AccessDecision> {
  const gated = baseAccessGate(args.row, args.organizationId);
  if (gated) return gated;
  const row = defined(args.row);
  if (row.requesterType === "VIEWER") {
    return { ok: false, code: "not_found", message: "Download not found" };
  }
  const scope = await scopeStatus(row);
  if (scope === "gone") {
    return {
      ok: false,
      code: "gone",
      message: "The source content is no longer available",
    };
  }
  if (scope === "unknown") {
    return {
      ok: false,
      code: "unavailable",
      message: "Could not verify the source content. Please try again.",
    };
  }
  return { ok: true, row };
}
export async function canAccessViewerDownload(args: {
  row: DownloadRow | null;
  organizationId: string;
  linkId: string;
  viewId: string;
}): Promise<AccessDecision> {
  const gated = baseAccessGate(args.row, args.organizationId);
  if (gated) return gated;
  const row = defined(args.row);
  if (
    row.requesterType !== "VIEWER" ||
    row.linkId !== args.linkId ||
    row.viewId !== args.viewId
  ) {
    return { ok: false, code: "not_found", message: "Download not found" };
  }
  // Scope liveness only (room archived / folder active): link liveness is
  // the caller's job (guardViewerLink in requireViewerSession).
  const liveness = await scopeStatus({
    ...row,
    dataroomId: row.dataroomId ?? null,
  });
  if (liveness === "gone") {
    return {
      ok: false,
      code: "gone",
      message: "The link is no longer available",
    };
  }
  if (liveness === "unknown") {
    return {
      ok: false,
      code: "unavailable",
      message: "Could not verify the source content. Please try again.",
    };
  }
  return { ok: true, row };
}
/** `unknown` means the check failed: never report the source as gone. */
type ScopeStatus = "alive" | "gone" | "unknown";

async function scopeStatus(row: {
  organizationId: string;
  requestedBy: string | null;
  dataroomId: string | null;
  scopeType: string | null;
  scopeId: string | null;
}): Promise<ScopeStatus> {
  try {
    const checks: Promise<boolean>[] = [];
    if (row.dataroomId) {
      checks.push(
        db.query.dataRoom
          .findFirst({
            columns: { id: true, isArchived: true },
            where: {
              id: row.dataroomId,
              organizationId: row.organizationId,
            },
          })
          .then((room) => !!room && !room.isArchived),
      );
    }
    if (
      (row.scopeType === "LIBRARY_FOLDER" ||
        row.scopeType === "PERSONAL_FOLDER" ||
        row.scopeType === "DATAROOM_FOLDER") &&
      row.scopeId
    ) {
      const scopeId = row.scopeId;
      const ownerId = row.requestedBy;
      if (row.scopeType === "PERSONAL_FOLDER" && !ownerId) {
        return "gone";
      }
      checks.push(
        db.query.node
          .findFirst({
            columns: { id: true },
            where: {
              id: scopeId,
              organizationId: row.organizationId,
              spaceType:
                row.scopeType === "PERSONAL_FOLDER"
                  ? "PERSONAL"
                  : row.scopeType === "DATAROOM_FOLDER"
                    ? "DATAROOM"
                    : "LIBRARY",
              status: "active",
              ...(row.scopeType === "PERSONAL_FOLDER" && ownerId
                ? { ownerId }
                : {}),
            },
          })
          .then((folder) => !!folder),
      );
    }
    return (await Promise.all(checks)).every(Boolean) ? "alive" : "gone";
  } catch (error) {
    console.error("[downloads] Scope check failed:", error);
    return "unknown";
  }
}

/** True only when the scope is known to be alive. */
export async function isScopeAlive(row: {
  organizationId: string;
  requestedBy: string | null;
  dataroomId: string | null;
  scopeType: string | null;
  scopeId: string | null;
}): Promise<boolean> {
  return (await scopeStatus(row)) === "alive";
}
/** Fetch-time manifest recheck (docs accessible, source nodes active).
 *  Archive exports fail closed without a manifest; single generated files
 *  (contacts export) legitimately have none. */
export async function assertManifestAccessible(args: {
  manifest: DownloadManifest | null;
  organizationId: string;
  requireManifest?: boolean;
  resolveAccessibleIds: (documentIds: string[]) => Promise<Set<string>>;
}): Promise<void> {
  const {
    manifest,
    organizationId,
    requireManifest = true,
    resolveAccessibleIds,
  } = args;
  if (!manifest || manifest.items.length === 0) {
    if (requireManifest) {
      throw new ApiError({
        code: "unprocessable_entity",
        message:
          "This download can no longer be verified. Request a new export.",
      });
    }
    return;
  }
  const docIds = [...new Set(manifest.items.map((item) => item.documentId))];
  const accessible = await resolveAccessibleIds(docIds);
  if (docIds.some((id) => !accessible.has(id))) {
    throw new ApiError({
      code: "forbidden",
      message: "Some files are no longer available to you",
    });
  }
  const sourceNodeIds = [
    ...new Set(
      manifest.items
        .map((item) => item.sourceNodeId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  if (sourceNodeIds.length > 0) {
    const activeNodes = await db.query.node.findMany({
      columns: { id: true },
      where: {
        id: { in: sourceNodeIds },
        organizationId,
        status: "active",
      },
    });
    if (activeNodes.length !== sourceNodeIds.length) {
      throw new ApiError({
        code: "forbidden",
        message: "Some files are no longer available to you",
      });
    }
  }
}

export type DownloadJsonRow = Pick<
  DownloadRow,
  | "id"
  | "status"
  | "dataroomId"
  | "zipFileName"
  | "fileCount"
  | "processedItems"
  | "totalItems"
  | "progressPct"
  | "accessExpiresAt"
  | "artifactExpiresAt"
  | "createdAt"
  | "failureCode"
>;

export function toDownloadJson(row: DownloadJsonRow) {
  const artifactExpiry = row.artifactExpiresAt ?? row.accessExpiresAt;
  return {
    id: row.id,
    status: row.status,
    dataroomId: row.dataroomId,
    fileName: row.zipFileName,
    fileCount: row.fileCount,
    processedItems: row.processedItems ?? 0,
    totalItems: row.totalItems ?? row.fileCount,
    progressPct: row.progressPct ?? 0,
    accessExpiresAt: (
      row.accessExpiresAt ??
      artifactExpiry ??
      row.createdAt
    ).toISOString(),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    failureCode: row.failureCode,
  };
}
