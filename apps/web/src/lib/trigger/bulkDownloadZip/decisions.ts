import type { WatermarkConfig } from "@/features/links/shared/utils/linkUtils";
import {
  downloadZipWatermarkPolicy,
  zipWatermarkPolicyMismatch,
} from "@/features/viewer/shared/downloads/watermarkPolicy";
import type { WatermarkViewerStamp } from "@/lib/utils/watermark/watermarkUtils";

/** The watermark snapshot stored on a queued bulk ZIP job. */
export type BulkDownloadZipWatermark =
  | { enabled: false }
  | {
      enabled: true;
      config: WatermarkConfig;
      viewerStamp: Partial<WatermarkViewerStamp>;
    };

/** Parse the stored snapshot. Enabled-but-unreadable fails closed: a caller
 *  treating it as watermarked would otherwise ship clean bytes. */
export function coerceWatermark(raw: unknown): BulkDownloadZipWatermark {
  if (
    raw &&
    typeof raw === "object" &&
    (raw as { enabled?: boolean | undefined }).enabled === true
  ) {
    const candidate = raw as {
      config?: unknown;
      viewerStamp?: unknown;
    };
    if (typeof candidate.config !== "object" || candidate.config === null) {
      throw new Error("Watermark configuration is invalid");
    }
    return {
      enabled: true,
      config: candidate.config as WatermarkConfig,
      viewerStamp:
        typeof candidate.viewerStamp === "object" &&
        candidate.viewerStamp !== null
          ? candidate.viewerStamp
          : {},
    };
  }
  return { enabled: false };
}

/** Terminal failure codes a bulk ZIP row can carry. */
export type BulkZipFailureCode =
  | "ARTIFACT_EXPIRED"
  | "CANCELLED"
  | "MISSING_MANIFEST"
  | "SOURCE_READ_FAILED"
  | "WATERMARK_FAILED"
  | "ZIP_BUILD_FAILED";

/** Source-read failures are recognized from the message: the errors cross
 *  library boundaries (S3 SDK, fetch, archiver) without a stable code. */
export function failureCodeForMessage(
  message: string,
): "SOURCE_READ_FAILED" | "ZIP_BUILD_FAILED" {
  return /fetch|Failed to fetch|Empty response|S3|stream/i.test(message)
    ? "SOURCE_READ_FAILED"
    : "ZIP_BUILD_FAILED";
}

/** The code written when an attempt ends: cancellation wins, then an explicit
 *  watermark failure, then the message heuristic. */
export function classifyBulkZipFailure(args: {
  message: string;
  code?: string | null | undefined;
  cancelled: boolean;
}): BulkZipFailureCode {
  if (args.cancelled) return "CANCELLED";
  if (args.code === "WATERMARK_FAILED" || /watermark/i.test(args.message)) {
    return "WATERMARK_FAILED";
  }
  return failureCodeForMessage(args.message);
}

/** A user cancel surfaces either as a coded error or as the message. */
export function isCancellationError(error: {
  message: string;
  code?: string | null | undefined;
}): boolean {
  return error.code === "CANCELLED" || error.message === "Cancelled by user";
}

/** A live build can own an in-flight multipart upload: ending it by cancel or
 *  revoke must abort that upload, not just flip the row (a killed worker never
 *  reaches its own abort). */
export function needsMultipartAbort(status: string): boolean {
  return status === "RUNNING" || status === "CANCELLING";
}

/** A prebuild refusal is terminal: the row is failed and the attempt ends. */
type PrebuildFailure = {
  kind: "failed";
  failureCode: BulkZipFailureCode;
  message: string;
};

/** The expiry that makes a queued build pointless: the artifact is what the
 *  user opens, the access window is the fallback. */
function queuedExpiryOf(row: {
  artifactExpiresAt?: Date | null | undefined;
  accessExpiresAt?: Date | null | undefined;
}): Date | null {
  return row.artifactExpiresAt ?? row.accessExpiresAt ?? null;
}

export function expiredBeforeBuild(args: {
  artifactExpiresAt?: Date | null | undefined;
  accessExpiresAt?: Date | null | undefined;
  now: number;
}): PrebuildFailure | null {
  const expiry = queuedExpiryOf(args);
  if (expiry && expiry.getTime() <= args.now) {
    return {
      kind: "failed",
      failureCode: "ARTIFACT_EXPIRED",
      message: "Export expired before it could be built",
    };
  }
  return null;
}

/** The manifest a build can proceed with: null when absent or empty. */
export function manifestForBuild<T extends { items: readonly unknown[] }>(
  manifest: T | null | undefined,
): T | null {
  return manifest?.items.length ? manifest : null;
}

/** Items the rebuild could not produce: an incomplete or empty archive fails
 *  closed (order matches the worker: incomplete first, then empty). */
export function rebuiltItemsFailure(args: {
  available: number;
  expected: number;
}): PrebuildFailure | null {
  if (args.available !== args.expected) {
    return {
      kind: "failed",
      failureCode: "SOURCE_READ_FAILED",
      message: `Archive incomplete: ${args.available} of ${args.expected} files available`,
    };
  }
  if (args.available === 0) {
    return {
      kind: "failed",
      failureCode: "SOURCE_READ_FAILED",
      message: "Source files are no longer available",
    };
  }
  return null;
}

/** Watermark policy at build time: unreadable settings and a policy that
 *  changed since queueing both refuse the build. */
export function watermarkFailureForBuild(args: {
  enabled: boolean;
  current: WatermarkConfig | null;
  stored: BulkDownloadZipWatermark;
}): PrebuildFailure | null {
  if (args.enabled && !args.current) {
    return {
      kind: "failed",
      failureCode: "WATERMARK_FAILED",
      message: "Watermark settings could not be read",
    };
  }
  if (
    zipWatermarkPolicyMismatch({
      current: downloadZipWatermarkPolicy(args.current),
      stored: args.stored,
    })
  ) {
    return {
      kind: "failed",
      failureCode: "WATERMARK_FAILED",
      message: "Watermark settings changed since this export was prepared",
    };
  }
  return null;
}
