import "server-only";

import { and, countDistinct, db, eq, sql, sum, type DbOrTx } from "@hvelv/db";
import { document, DocumentVersion } from "@hvelv/db/schema";

import type { ViewerQuota } from "@/features/sharing/shared/file-requests/uploads/myUploads.ts";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { formatFileSize } from "@/lib/utils/text/format";

const VIEWER_LINK_MAX_FILES = 500;
const VIEWER_LINK_MAX_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB

type ViewerQuotaUsage = Pick<ViewerQuota, "files" | "bytes">;

type ViewerQuotaInput = {
  organizationId: string;
  linkId: string;
  viewerId: string;
};

type Violation = { code: string; message: string };

async function viewerUsage(
  client: DbOrTx,
  opts: ViewerQuotaInput,
): Promise<ViewerQuotaUsage> {
  const [row] = await client
    .select({
      // File slots free up on trash; bytes stay charged (S3 retention).
      files: countDistinct(
        sql`case when ${document.status} = 'active' then ${document.id} end`,
      ),
      bytes: sum(DocumentVersion.fileSize),
    })
    .from(document)
    .innerJoin(DocumentVersion, eq(DocumentVersion.documentId, document.id))
    .where(
      and(
        eq(document.organizationId, opts.organizationId),
        eq(document.sourceLinkId, opts.linkId),
        eq(document.uploadedByViewerId, opts.viewerId),
        // Bytes count every retained version (superseded versions stay in
        // S3 like trashed ones); files use countDistinct on the document.
        eq(document.isAgreement, false),
      ),
    );
  return {
    files: Number(row?.files ?? 0),
    bytes: Number(row?.bytes ?? 0),
  };
}

function violation(
  usage: ViewerQuotaUsage,
  additionalFiles = 0,
  additionalBytes = 0,
): Violation | null {
  if (usage.files + additionalFiles > VIEWER_LINK_MAX_FILES) {
    return {
      code: "quota_files",
      message: `Upload limit reached: this link allows ${VIEWER_LINK_MAX_FILES} files per viewer (${usage.files} uploaded).`,
    };
  }
  if (usage.bytes + additionalBytes > VIEWER_LINK_MAX_BYTES) {
    return {
      code: "quota_bytes",
      message: `Storage limit reached: this link allows ${formatFileSize(VIEWER_LINK_MAX_BYTES)} per viewer (${formatFileSize(usage.bytes)} uploaded).`,
    };
  }
  return null;
}

export async function viewerLinkQuota(
  opts: ViewerQuotaInput,
): Promise<ViewerQuota> {
  return {
    ...(await viewerUsage(db, opts)),
    maxFiles: VIEWER_LINK_MAX_FILES,
    maxBytes: VIEWER_LINK_MAX_BYTES,
  };
}

export async function assertViewerLinkQuota(
  opts: ViewerQuotaInput & {
    additionalFiles?: number | undefined;
    additionalBytes?: number | undefined;
  },
): Promise<{ ok: true } | (Violation & { ok: false })> {
  const exceeded = violation(
    await viewerUsage(db, opts),
    opts.additionalFiles ?? 0,
    opts.additionalBytes ?? 0,
  );
  return exceeded ? { ok: false, ...exceeded } : { ok: true };
}

export class ViewerQuotaError extends Error {
  readonly code: string;

  constructor(violation: Violation) {
    super(violation.message);
    this.name = "ViewerQuotaError";
    this.code = violation.code;
  }
}

export async function chargeViewerLinkQuota(
  tx: DbOrTx,
  opts: ViewerQuotaInput,
): Promise<void> {
  await advisoryXactLock(
    tx,
    `viewer-quota:${opts.organizationId}:${opts.linkId}:${opts.viewerId}`,
  );
  const exceeded = violation(await viewerUsage(tx, opts));
  if (exceeded) throw new ViewerQuotaError(exceeded);
}
