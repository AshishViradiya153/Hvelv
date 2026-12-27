import "server-only";

import { ApiError } from "@/lib/api/errors";
import {
  buildCursorScope,
  decodeCursorPayload,
  encodeCursorPayload,
} from "@/lib/api/scopedCursor";

/** Keyset position in the contact-visits default order
 *  (`viewCount desc, lastViewedAt desc, contentId asc`). */
export type ContactVisitCursor = {
  viewCount: number;
  lastViewedAt: Date;
  contentId: string;
};

/** The only order the grouped visit query can page by keyset today. */
export const CONTACT_VISITS_KEYSET_SORT = "viewCount:desc";

const CURSOR_VERSION = "cv1";

export function contactVisitsCursorScope(input: {
  organizationId: string;
  viewerId: string;
  since?: Date | undefined;
  until?: Date | undefined;
  contentName?: string | undefined;
}): string {
  return buildCursorScope("contact-visits", {
    ...input,
    sort: CONTACT_VISITS_KEYSET_SORT,
  });
}

export function encodeContactVisitCursor(
  cursor: ContactVisitCursor,
  scope: string,
): string {
  return encodeCursorPayload(
    scope,
    `${CURSOR_VERSION}|${cursor.viewCount}|${cursor.lastViewedAt.toISOString()}`,
    cursor.contentId,
  );
}

/** Malformed is a 400: a cursor pager must never silently restart at page 1. */
export function decodeContactVisitCursor(
  raw: string | undefined,
  scope: string,
): ContactVisitCursor | undefined {
  if (!raw) return undefined;
  const payload = decodeCursorPayload(raw);
  if (!payload || payload.scope !== scope || payload.expiresAt <= Date.now()) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  const [version, rawCount, rawViewedAt] = payload.sortTime.split("|");
  const viewCount = Number(rawCount);
  const lastViewedAt = new Date(rawViewedAt ?? "");
  if (
    version !== CURSOR_VERSION ||
    !Number.isFinite(viewCount) ||
    Number.isNaN(lastViewedAt.getTime())
  ) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  return { viewCount, lastViewedAt, contentId: payload.rowId };
}
