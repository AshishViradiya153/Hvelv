import "server-only";

import type { SQL } from "@hvelv/db";
import { View } from "@hvelv/db/schema";

import { keysetCondition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import {
  buildCursorScope,
  decodeDateCursorStrict,
  encodeCursorPayload,
} from "@/lib/api/scopedCursor";
import { isUuid } from "@/lib/utils/isUuid";

export type VisitCursor = { viewedAt: Date; viewId: string };

export function visitKeysetDesc(cursor: VisitCursor): SQL {
  return keysetCondition(
    View.viewedAt,
    View.id,
    { at: cursor.viewedAt, id: cursor.viewId },
    "desc",
  );
}

export function nextVisitCursor(
  rows: readonly VisitCursor[],
  opts: { hasMore: boolean },
): VisitCursor | undefined {
  if (!opts.hasMore) return undefined;
  const last = rows.at(-1);
  return last ? { viewedAt: last.viewedAt, viewId: last.viewId } : undefined;
}

export function linkVisitsCursorScope(input: {
  organizationId: string;
  linkId: string;
  since?: Date | undefined;
  until?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
}): string {
  return buildCursorScope("link-visits", input);
}

export function documentVisitsCursorScope(input: {
  organizationId: string;
  userId?: string | undefined;
  scope?: "ALL" | "SHARED" | undefined;
  documentId: string;
  since?: Date | undefined;
  until?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  downloadedOnly?: boolean | undefined;
  agreementOnly?: boolean | undefined;
  internalOnly?: boolean | undefined;
  incremental?: boolean | undefined;
  dataRoomIds?: string[] | undefined;
  excludedDataRoomIds?: string[] | undefined;
}): string {
  return buildCursorScope("document-visits", input);
}

/** The opaque visit cursor: sort time and row id bound to its endpoint/filters. */
export function encodeVisitCursor(cursor: VisitCursor, scope: string): string {
  return encodeCursorPayload(
    scope,
    cursor.viewedAt.toISOString(),
    cursor.viewId,
  );
}

/** Malformed is a 400: a cursor pager must never be handed page 1 twice. */
export function decodeVisitCursor(
  raw: string | undefined | null,
  scope: string,
): VisitCursor | undefined {
  const row = decodeDateCursorStrict(raw, scope);
  if (!row) return undefined;
  if (!isUuid(row.rowId)) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  return { viewedAt: new Date(row.sortTime), viewId: row.rowId };
}
