import "server-only";

import type { NextResponse } from "next/server";

import { and, db, eq, type DbOrTx } from "@hvelv/db";
import {
  dataRoom,
  document,
  Link,
  node,
  ViewerGroup,
  WebhookEndpoint,
} from "@hvelv/db/schema";

import { ApiError } from "@/lib/api/errors";
import { ROW_VERSION_HEADER } from "@/lib/api/etagSnapshot";

const MAX_ROW_VERSION = 2_147_483_647;

/** Tables whose `rowVersion` the `bump_row_version` trigger maintains. */
export const VERSIONED = {
  link: Link,
  document,
  folder: node,
  dataroom: dataRoom,
  group: ViewerGroup,
  webhook: WebhookEndpoint,
} as const;

type Versioned = (typeof VERSIONED)[keyof typeof VERSIONED];

function scope(table: Versioned, id: string, organizationId: string) {
  return and(eq(table.id, id), eq(table.organizationId, organizationId));
}

/** Read before the tagged representation: a newer body under an older version costs a 412, never a lost update. */
export async function readRowVersion(
  table: Versioned,
  id: string,
  organizationId: string,
): Promise<number | null> {
  const [found] = await db
    .select({ rowVersion: table.rowVersion })
    .from(table)
    .where(scope(table, id, organizationId));
  return found?.rowVersion ?? null;
}

export function withRowVersion(
  response: NextResponse,
  rowVersion: number | null,
): NextResponse {
  if (rowVersion !== null) {
    response.headers.set(ROW_VERSION_HEADER, String(rowVersion));
  }
  return response;
}

/** `If-Match` is the client-read version; only the version part of the ETag is checked. */
export function ifMatchVersion(request: Request): number | null {
  const header = request.headers.get("if-match")?.trim();
  if (!header || header === "*") return null;
  const tags = header
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  if (tags.length !== 1) {
    throw new ApiError({
      code: "bad_request",
      message: "If-Match accepts exactly one ETag",
    });
  }
  const match = /^(?:W\/)?"(\d{1,10})(?:\.[0-9a-f]{1,16})?"$/.exec(
    tags[0] ?? "",
  );
  const version = match?.[1] ? Number(match[1]) : NaN;
  if (!match || !Number.isInteger(version) || version > MAX_ROW_VERSION) {
    throw new ApiError({
      code: "precondition_failed",
      message: "If-Match does not match the current ETag",
    });
  }
  return version;
}

/** Locks the row until the transaction ends and fails 412 when it moved past `expected`. */
export async function claimRowVersion(
  tx: DbOrTx,
  table: Versioned,
  id: string,
  organizationId: string,
  expected: number | null | undefined,
): Promise<void> {
  if (expected === null || expected === undefined) return;
  const [found] = await tx
    .select({ rowVersion: table.rowVersion })
    .from(table)
    .where(scope(table, id, organizationId))
    .for("update");
  if (!found) {
    throw new ApiError({
      code: "not_found",
      message: "The resource no longer exists.",
    });
  }
  if (found.rowVersion !== expected) {
    throw new ApiError({
      code: "precondition_failed",
      message:
        "The resource changed since it was read. Fetch it again and retry.",
    });
  }
}
