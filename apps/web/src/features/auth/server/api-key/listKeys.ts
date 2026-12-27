import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { and, db, desc, eq } from "@hvelv/db";
import { ApiKey } from "@hvelv/db/schema";

import type { OrganizationContext } from "@/lib/api/context";
import {
  cursorPage,
  cursorQuerySchema,
  decodeCursor,
  keysetCondition,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { buildCursorScope } from "@/lib/api/scopedCursor";

import { toApiKey } from "./serialize";

export const listKeysQuerySchema = cursorQuerySchema.strict();

export async function listKeys(
  request: NextRequest,
  context: OrganizationContext,
) {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  delete params["organizationId"];
  delete params["slug"];
  const query = listKeysQuerySchema.parse(params);
  const sortKey = buildCursorScope("api-keys:createdAt", {
    organizationId: context.organizationId,
  });
  const cursorInput = resolveForwardCursorInput(query);
  const after = decodeCursor(sortKey, cursorInput, "date");
  // Explicit public columns only: never fetch keyHash (secret safety must
  // not depend solely on the serializer remembering to drop it).
  const rows = await db
    .select({
      id: ApiKey.id,
      organizationId: ApiKey.organizationId,
      name: ApiKey.name,
      keyPrefix: ApiKey.keyPrefix,
      dataroomIds: ApiKey.dataroomIds,
      linkIds: ApiKey.linkIds,
      owner: ApiKey.owner,
      expiresAt: ApiKey.expiresAt,
      lastUsedAt: ApiKey.lastUsedAt,
      ipAllowlist: ApiKey.ipAllowlist,
      createdAt: ApiKey.createdAt,
      updatedAt: ApiKey.updatedAt,
    })
    .from(ApiKey)
    .where(
      and(
        eq(ApiKey.organizationId, context.organizationId),
        after
          ? keysetCondition(ApiKey.createdAt, ApiKey.id, after, "desc")
          : undefined,
      ),
    )
    .orderBy(desc(ApiKey.createdAt), desc(ApiKey.id))
    .limit(query.limit + 1);
  const page = cursorPage(
    rows,
    { limit: query.limit, sortKey },
    (row) => ({ at: row.createdAt, id: row.id }),
    (row) => toApiKey(row),
  );
  return NextResponse.json({
    ...page,
    ...(query.includeTotal
      ? {
          totalCount: await db.$count(
            ApiKey,
            eq(ApiKey.organizationId, context.organizationId),
          ),
        }
      : {}),
  });
}
