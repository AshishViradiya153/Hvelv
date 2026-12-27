import "server-only";

import { safeDestr } from "destr";

import type { TinybirdQuery, TinybirdStats } from "@/lib/tinybird/client";
import type { JsonValue } from "@/lib/types/jsonValue";

export function safeJsonParse(jsonString: string | null): JsonValue | null {
  if (!jsonString) return null;
  try {
    return safeDestr<JsonValue>(jsonString);
  } catch {
    return null;
  }
}

export type PipeOutcome<T> = {
  data: T[];
  /** A pipe-level LIMIT dropped rows; the list is a subset. */
  truncated?: boolean | undefined;
  stats?: TinybirdStats | undefined;
};

/** Scan volume past which a pipe is reading more than the screen can use. */
const PIPE_WARN_ROWS_READ = 1_000_000;
const PIPE_WARN_ELAPSED_MS = 5_000;

/** Runs a Tinybird pipe and surfaces any failure to the caller. */
export async function runPipe<T>(
  label: string,
  promise: Promise<TinybirdQuery<T>>,
): Promise<PipeOutcome<T>> {
  const result = await promise;
  const { rowsRead, bytesRead, elapsed } = result.stats;
  if (
    (rowsRead !== undefined && rowsRead > PIPE_WARN_ROWS_READ) ||
    (elapsed !== undefined && elapsed > PIPE_WARN_ELAPSED_MS)
  ) {
    console.warn(
      `[analytics] Tinybird pipe ${label} read ${rowsRead ?? "?"} rows (${bytesRead ?? "?"} bytes) in ${elapsed ?? "?"}ms`,
    );
  }
  return result;
}

/** Dataroom session view id denormalized into `viewId` at ingest: `dataRoomViewId` on document
 *  events, `viewId` on session open events. */
export function viewIdFromMeta(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const m = metadata as Record<string, unknown>;
  const sessionId = m["dataRoomViewId"] ?? m["viewId"];
  if (typeof sessionId === "string" && sessionId.length > 0) return sessionId;
  return null;
}

export interface AuditLogViewerIdentity {
  viewerEmail: string | null;
  viewerName: string | null;
}

export function viewerFromAuditMeta(
  actorName: string,
  rawMetadata: unknown,
): AuditLogViewerIdentity {
  const meta =
    rawMetadata &&
    typeof rawMetadata === "object" &&
    !Array.isArray(rawMetadata)
      ? (rawMetadata as Record<string, unknown>)
      : null;

  const metaEmail =
    typeof meta?.["email"] === "string" ? meta["email"]["trim"]() : null;
  const metaViewerEmail =
    typeof meta?.["viewerEmail"] === "string"
      ? meta["viewerEmail"]["trim"]()
      : null;
  const actorEmail =
    typeof meta?.["actorEmail"] === "string"
      ? meta["actorEmail"]["trim"]()
      : null;

  const viewerEmail =
    actorEmail ||
    metaEmail ||
    metaViewerEmail ||
    (actorName.includes("@") ? actorName.trim() : null);

  const viewerName =
    actorName && !actorName.includes("@") ? actorName.trim() : null;

  return { viewerEmail, viewerName };
}
