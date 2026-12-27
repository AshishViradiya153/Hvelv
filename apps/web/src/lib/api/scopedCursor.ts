import "server-only";

import { createHmac } from "node:crypto";

import { CURSOR_TTL_MS, cursorSecrets, splitPage } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";
import { stableStringifySorted } from "@/lib/utils/stableStringify";
import { toTinybirdDateTime } from "@/lib/utils/text/format";

const CURSOR_SEP = "\x1f";

export type CursorPayload = {
  scope: string;
  sortTime: string;
  rowId: string;
  /** Expiry epoch-ms. */
  expiresAt: number;
};

function decodeBase64Url(raw: string): string {
  return Buffer.from(raw, "base64url").toString("utf8");
}

function cursorKey(domain: string, secret: string): string {
  return `${domain}:${secret}`;
}

/** Scoped cursors expire on the shared cursor policy (CURSOR_TTL_MS). */
const SCOPED_CURSOR_TTL_MS = CURSOR_TTL_MS;

export function buildCursorScope(endpoint: string, value: unknown): string {
  // Scope digests intentionally key off BETTER_AUTH_SECRET (not the rotatable
  // cursor-signing secret) so CURSOR_SECRET rotation never orphans live cursors.
  const digest = createHmac(
    "sha256",
    cursorKey("cursor-scope", env.BETTER_AUTH_SECRET),
  )
    .update(stableStringifySorted({ endpoint, value }))
    .digest("hex")
    .slice(0, 32);
  return `${endpoint}:${digest}`;
}

/** Actor fingerprint for cursor scopes: broad-key cursors must not decode under narrowed keys. */
export function actorScopeFields(actor: {
  organizationId: string;
  userId: string;
  scope: "ALL" | "SHARED";
  dataroomIds?: readonly string[] | null | undefined;
  linkIds?: readonly string[] | null | undefined;
}): Record<string, unknown> {
  return {
    organizationId: actor.organizationId,
    userId: actor.userId,
    scope: actor.scope,
    dataroomIds: actor.dataroomIds ? [...actor.dataroomIds].sort() : null,
    linkIds: actor.linkIds ? [...actor.linkIds].sort() : null,
  };
}

function payloadSignature(secret: string, body: string): string {
  return createHmac("sha256", cursorKey("cursor-payload", secret))
    .update(body)
    .digest("hex")
    .slice(0, 32);
}

function verifyPayloadSignature(body: string, signature: string): boolean {
  return cursorSecrets().some((secret) =>
    secureEqual(signature, payloadSignature(secret, body)),
  );
}

export function encodeCursorPayload(
  scope: string,
  sortTime: string,
  rowId: string,
  opts?: { ttlMs?: number | undefined },
): string {
  const expiresAt = Date.now() + (opts?.ttlMs ?? SCOPED_CURSOR_TTL_MS);
  const body = Buffer.from(
    `${scope}${CURSOR_SEP}${sortTime}${CURSOR_SEP}${rowId}${CURSOR_SEP}${expiresAt}`,
    "utf8",
  ).toString("base64url");
  return `${body}.${payloadSignature(cursorSecrets()[0], body)}`;
}

/** Expiring signature (`<exp>.<hmac>`) over a triple transported in separate fields. */
export function signCursorParts(
  scope: string,
  sortTime: string,
  rowId: string,
): string {
  const expiresAt = Date.now() + SCOPED_CURSOR_TTL_MS;
  const body = `${scope}${CURSOR_SEP}${sortTime}${CURSOR_SEP}${rowId}${CURSOR_SEP}${expiresAt}`;
  return `${expiresAt}.${payloadSignature(cursorSecrets()[0], body)}`;
}

export function verifyCursorParts(
  scope: string,
  sortTime: string,
  rowId: string,
  signature: string | undefined,
): boolean {
  if (!signature) return false;
  const separator = signature.indexOf(".");
  if (separator <= 0) return false;
  const expiresAt = Number(signature.slice(0, separator));
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  const body = `${scope}${CURSOR_SEP}${sortTime}${CURSOR_SEP}${rowId}${CURSOR_SEP}${expiresAt}`;
  const sig = signature.slice(separator + 1);
  return cursorSecrets().some((secret) =>
    secureEqual(sig, payloadSignature(secret, body)),
  );
}

const MAX_CURSOR_LENGTH = 2048;

export function decodeCursorPayload(raw: string): CursorPayload | undefined {
  // Cursors arrive in a query string; refuse oversized input before decoding.
  if (raw.length > MAX_CURSOR_LENGTH) return undefined;
  const separator = raw.lastIndexOf(".");
  if (separator <= 0 || separator === raw.length - 1) return undefined;
  const body = raw.slice(0, separator);
  if (!verifyPayloadSignature(body, raw.slice(separator + 1))) {
    return undefined;
  }
  let decoded: string;
  try {
    decoded = decodeBase64Url(body);
  } catch {
    return undefined;
  }
  // Format: scope SEP sortTime SEP rowId SEP expiresAt (expiry required).
  const parts = decoded.split(CURSOR_SEP);
  if (parts.length !== 4) return undefined;
  const [scope, sortTime, rowId, expiresRaw] = parts;
  if (!scope || !sortTime || !rowId || !expiresRaw) return undefined;
  if (!/^[A-Za-z0-9_:.-]{1,128}$/.test(rowId)) return undefined;
  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt)) return undefined;
  return { scope, sortTime, rowId, expiresAt };
}

export type RowCursor = {
  sortTime: string;
  rowId: string;
};

function encodeCursor(cursor: RowCursor, scope: string): string {
  return encodeCursorPayload(scope, cursor.sortTime, cursor.rowId);
}

function decodeCursorKind(
  raw: string | undefined | null,
  scope: string,
):
  { kind: "pipe"; cursor: RowCursor } | { kind: "none" } | { kind: "invalid" } {
  const trimmed = raw?.trim();
  if (!trimmed) return { kind: "none" };

  const payload = decodeCursorPayload(trimmed);
  if (!payload || payload.scope !== scope) return { kind: "invalid" };
  if (payload.expiresAt <= Date.now()) {
    return { kind: "invalid" };
  }
  return {
    kind: "pipe",
    cursor: { sortTime: payload.sortTime, rowId: payload.rowId },
  };
}

export function requestLimit(perPage: number): number {
  if (!Number.isFinite(perPage)) return 2;
  return Math.max(1, Math.floor(perPage)) + 1;
}

/** Blank → no cursor; malformed or foreign cursor → 400. */
function decodeCursorStrict(
  raw: string | undefined | null,
  scope: string,
): RowCursor | undefined {
  const decoded = decodeCursorKind(raw, scope);
  if (decoded.kind === "invalid") {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid cursor",
    });
  }
  return decoded.kind === "pipe" ? decoded.cursor : undefined;
}

/** Row cursors whose sort time is a timestamp, not an arbitrary pipe value. */
export function decodeDateCursorStrict(
  raw: string | undefined | null,
  scope: string,
): RowCursor | undefined {
  const cursor = decodeCursorStrict(raw, scope);
  if (!cursor) return undefined;
  const at = new Date(cursor.sortTime);
  if (Number.isNaN(at.getTime())) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  return cursor;
}

export function slicePage<T>(
  rows: T[],
  perPage: number,
): {
  items: T[];
  hasMore: boolean;
} {
  const { served, hasMore } = splitPage(
    rows,
    Number.isFinite(perPage) ? Math.max(1, Math.floor(perPage)) : 1,
  );
  return { items: served, hasMore };
}

export function nextCursorFromRow(
  row: { sortTime: string; rowId: string } | undefined,
  hasMore: boolean,
  scope: string,
): string | undefined {
  if (!hasMore || !row?.sortTime || !row.rowId) return undefined;
  return encodeCursor({ sortTime: row.sortTime, rowId: row.rowId }, scope);
}

export function tinybirdListPaging(opts: {
  perPage: number;
  page: number;
  cursor?: RowCursor | undefined;
  offset: (page: number, perPage: number) => number;
}): {
  limit: number;
  offset?: number | undefined;
  cursorTime?: string | undefined;
  cursorId?: string | undefined;
} {
  const perPage = Number.isFinite(opts.perPage)
    ? Math.max(1, Math.floor(opts.perPage))
    : 1;
  const page = Number.isFinite(opts.page)
    ? Math.max(1, Math.floor(opts.page))
    : 1;
  const limit = requestLimit(perPage);
  if (opts.cursor) {
    return {
      limit,
      // Pipes emit ISO-8601; Tinybird params demand the space/ms form.
      cursorTime: toTinybirdDateTime(opts.cursor.sortTime),
      cursorId: opts.cursor.rowId,
    };
  }
  return {
    limit,
    offset: opts.offset(page, perPage),
  };
}
