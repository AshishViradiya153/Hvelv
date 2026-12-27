import "server-only";

import { createHmac } from "node:crypto";
import { z } from "zod";

import { sql, type AnyColumn, type SQL } from "@hvelv/db";
import {
  cursorQuerySchema,
  extendCursorQuery,
} from "@hvelv/shared/api/pagination";

import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

/** Shared cursor lifetime for every cursor family (scopedCursor included). */
export const CURSOR_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

export { cursorQuerySchema, extendCursorQuery };

/** Merge `cursor`/`starting_after` and `before`/`ending_before` aliases. */
export function resolveCursorInput(input: {
  cursor?: string | undefined;
  before?: string | undefined;
  starting_after?: string | undefined;
  ending_before?: string | undefined;
}): { cursor?: string | undefined; before?: string | undefined } {
  const { cursor, before, starting_after, ending_before } = input;
  if (cursor && starting_after && cursor !== starting_after) {
    throw new ApiError({
      code: "bad_request",
      message: "`cursor` and `starting_after` must not differ in one request.",
    });
  }
  if (before && ending_before && before !== ending_before) {
    throw new ApiError({
      code: "bad_request",
      message: "`before` and `ending_before` must not differ in one request.",
    });
  }
  return {
    cursor: cursor ?? starting_after,
    before: before ?? ending_before,
  };
}

/** Forward-only lists: resolve aliases, then refuse backward navigation
 * loudly instead of silently restarting at page 1. */
export function resolveForwardCursorInput(input: {
  cursor?: string | undefined;
  before?: string | undefined;
  starting_after?: string | undefined;
  ending_before?: string | undefined;
}): string | undefined {
  const resolved = resolveCursorInput(input);
  if (resolved.before) {
    throw new ApiError({
      code: "bad_request",
      message: "Backward pagination is not supported on this list.",
    });
  }
  return resolved.cursor;
}

export type CursorValueKind = "date" | "number";

export type CursorPosition = { at: Date | number; id: string };

const payloadSchema = z.object({
  k: z.string(),
  a: z.union([z.string(), z.number()]),
  d: z.boolean(),
  i: z.string().min(1),
  v: z.literal(2),
  /** Expiry epoch-ms. */
  exp: z.number(),
});

// Signing secrets, newest first; the previous secret still verifies, so rotation
// never invalidates in-flight pagination. One list shared by every cursor family.
export function cursorSecrets(): [string, ...string[]] {
  const primary = env.CURSOR_SECRET ?? env.BETTER_AUTH_SECRET;
  if (
    !env.CURSOR_SECRET &&
    !env.BETTER_AUTH_SECRET &&
    process.env.NODE_ENV === "production"
  ) {
    throw new Error("BETTER_AUTH_SECRET (or CURSOR_SECRET) must be set");
  }
  const secrets: string[] = [primary];
  if (env.CURSOR_SECRET_PREVIOUS) secrets.push(env.CURSOR_SECRET_PREVIOUS);
  return secrets as [string, ...string[]];
}

function cursorSignature(secret: string, body: string): string {
  return createHmac("sha256", `cursor-page:${secret}`)
    .update(body)
    .digest("hex")
    .slice(0, 32);
}

function verifyCursorSignature(body: string, signature: string): boolean {
  return cursorSecrets().some((secret) =>
    secureEqual(signature, cursorSignature(secret, body)),
  );
}

/** Opaque cursor; `sortKey` binds it to one list and order. */
export function encodeCursor(
  sortKey: string,
  position: CursorPosition,
  opts?: { ttlMs?: number | undefined },
): string {
  const isDate = position.at instanceof Date;
  const payload = {
    k: sortKey,
    a: isDate ? (position.at as Date).toISOString() : position.at,
    d: isDate,
    i: position.id,
    v: 2 as const,
    exp: Date.now() + (opts?.ttlMs ?? CURSOR_TTL_MS),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${cursorSignature(cursorSecrets()[0], body)}`;
}

/** Malformed is a 400: silently restarting at page 1 loops a client forever. */
export function decodeCursor(
  sortKey: string,
  raw: string | undefined,
  valueKind: "date",
): { at: Date; id: string } | undefined;
export function decodeCursor(
  sortKey: string,
  raw: string | undefined,
  valueKind: "number",
): { at: number; id: string } | undefined;
export function decodeCursor(
  sortKey: string,
  raw: string | undefined,
  valueKind: CursorValueKind,
): CursorPosition | undefined {
  if (!raw) return undefined;
  const invalid = () =>
    new ApiError({ code: "bad_request", message: "Invalid cursor" });
  const separator = raw.lastIndexOf(".");
  if (separator <= 0 || separator === raw.length - 1) throw invalid();
  const body = raw.slice(0, separator);
  if (!verifyCursorSignature(body, raw.slice(separator + 1))) {
    throw invalid();
  }
  let parsed: z.infer<typeof payloadSchema>;
  try {
    parsed = payloadSchema.parse(
      JSON.parse(Buffer.from(body, "base64url").toString("utf8")),
    );
  } catch {
    throw invalid();
  }

  if (parsed.exp <= Date.now()) throw invalid();

  if (
    parsed.k !== sortKey ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      parsed.i,
    )
  )
    throw invalid();

  if (valueKind === "date") {
    if (!parsed.d || typeof parsed.a !== "string") throw invalid();
    const at = new Date(parsed.a);
    if (Number.isNaN(at.getTime())) throw invalid();
    return { at, id: parsed.i };
  }

  if (parsed.d || typeof parsed.a !== "number" || !Number.isFinite(parsed.a)) {
    throw invalid();
  }
  return { at: parsed.a, id: parsed.i };
}

/** Row comparison after `position`, so Postgres walks the `(sort, id)` index. */
function olderThan(
  sortColumn: AnyColumn,
  idColumn: AnyColumn,
  position: CursorPosition,
): SQL {
  const at =
    position.at instanceof Date
      ? sql`${position.at.toISOString()}::timestamptz`
      : sql`${position.at}`;
  return sql`(${sortColumn}, ${idColumn}) < (${at}, ${position.id})`;
}

export type CursorDirection = "asc" | "desc";

/** Rows strictly after `position` in scan direction; `after`/`before` share this path. */
export function keysetCondition(
  sortColumn: AnyColumn,
  idColumn: AnyColumn,
  position: CursorPosition,
  direction: CursorDirection,
): SQL {
  return direction === "asc"
    ? newerThan(sortColumn, idColumn, position)
    : olderThan(sortColumn, idColumn, position);
}

/** Row comparison before `position` (asc-order windows / backward pages). */
function newerThan(
  sortColumn: AnyColumn,
  idColumn: AnyColumn,
  position: CursorPosition,
): SQL {
  const at =
    position.at instanceof Date
      ? sql`${position.at.toISOString()}::timestamptz`
      : sql`${position.at}`;
  return sql`(${sortColumn}, ${idColumn}) > (${at}, ${position.id})`;
}

export function cursorPageSchema<T extends z.core.$ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    pagination: z.object({
      nextCursor: z
        .string()
        .nullable()
        .describe(
          "Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page.",
        ),
      prevCursor: z
        .string()
        .nullable()
        .default(null)
        .describe(
          "Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.",
        ),
      hasMore: z.boolean(),
      direction: z
        .enum(["forward", "back"])
        .describe(
          "`forward` follows the list's `order`; `back` walks against it.",
        )
        .default("forward"),
    }),
    pageInfo: z
      .object({
        hasNextPage: z.boolean(),
        hasPreviousPage: z.boolean(),
        startCursor: z.string().nullable(),
        endCursor: z.string().nullable(),
      })
      .describe(
        "Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients.",
      ),
    totalCount: z
      .number()
      .int()
      .optional()
      .describe(
        "Present with `?includeTotal=true` when the list supplies a count.",
      ),
  });
}

export type CursorPageInfo = {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
};

export type CursorPage<T> = {
  data: T[];
  pagination: {
    nextCursor: string | null;
    prevCursor: string | null;
    hasMore: boolean;
    direction: "forward" | "back";
  };
  pageInfo: CursorPageInfo;
};

/** `hasPreviousPage` is true exactly when a usable `prevCursor` exists. */
export function cursorPageInfo(
  nextCursor: string | null,
  prevCursor: string | null,
): CursorPageInfo {
  return {
    hasNextPage: nextCursor !== null,
    hasPreviousPage: prevCursor !== null,
    startCursor: prevCursor,
    endCursor: nextCursor,
  };
}

/** Split a `limit + 1` fetch into the page to serve and proof of more. */
export function splitPage<T>(
  rows: T[],
  limit: number,
): { served: T[]; hasMore: boolean } {
  const hasMore = rows.length > limit;
  return { served: hasMore ? rows.slice(0, limit) : rows, hasMore };
}

/** `rows` must include `limit + 1` so `hasMore` is proven, not guessed. */
export function cursorPage<T, R>(
  rows: T[],
  query: {
    limit: number;
    sortKey: string;
  },
  positionOf: (row: T) => CursorPosition,
  toEntry: (row: T) => R,
): CursorPage<R> {
  const { served, hasMore } = splitPage(rows, query.limit);
  const last = served.at(-1);
  const nextCursor =
    hasMore && last ? encodeCursor(query.sortKey, positionOf(last)) : null;
  return {
    data: served.map(toEntry),
    pagination: {
      nextCursor,
      prevCursor: null,
      hasMore,
      direction: "forward",
    },
    pageInfo: cursorPageInfo(nextCursor, null),
  };
}
