import "server-only";

import { logger } from "@trigger.dev/sdk/v3";

export async function auditBulkDownloadFailed(args: {
  organizationId: string;
  jobId: string;
  dataroomId?: string | null | undefined;
  exportTitle?: string | null | undefined;
  scopeType?: string | null | undefined;
  linkId?: string | null | undefined;
  viewId?: string | null | undefined;
  failureCode: string;
}): Promise<void> {
  try {
    const { recordDownloadAudit } =
      await import("@/features/viewer/server/downloads/notify/downloadAudit");
    await recordDownloadAudit({
      organizationId: args.organizationId,
      dataroomId: args.dataroomId ?? null,
      jobId: args.jobId,
      action: "DOWNLOAD_FAILED",
      actor: { id: "system", type: "SYSTEM" },
      exportTitle: args.exportTitle ?? null,
      scopeType: args.scopeType ?? null,
      linkId: args.linkId ?? null,
      viewId: args.viewId ?? null,
      detail: { failureCode: args.failureCode },
    });
  } catch (auditError) {
    logger.error("[bulk-download-zip] audit write failed (best-effort)", {
      error: auditError,
    });
  }
}

export function throwWatermarkFailure(args: {
  jobId: string;
  safePath: string;
  cause: unknown;
}): never {
  const message =
    args.cause instanceof Error ? args.cause.message : String(args.cause);
  logger.error("[bulk-download-zip] Watermarking failed; failing closed", {
    jobId: args.jobId,
    safePath: args.safePath,
    message,
  });
  throw Object.assign(
    new Error(`Watermark failed for ${args.safePath}: ${message}`),
    { code: "WATERMARK_FAILED" },
  );
}
