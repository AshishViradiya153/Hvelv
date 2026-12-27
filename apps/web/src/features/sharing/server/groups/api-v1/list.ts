import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { groupsListQuerySchema } from "@hvelv/shared/api/schemas/groups";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toGroup } from "@/features/sharing/server/groups/api-v1/schema";
import { listGroups } from "@/features/sharing/server/groups/groups.service";
import {
  cursorPage,
  decodeCursor,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { actorScopeFields, buildCursorScope } from "@/lib/api/scopedCursor";
import { stripLocatorParams } from "@/lib/api/v1Resource";

export async function listGroupsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  // Dashboard offset mode: session transport (or ?page=) returns the
  // offset envelope (fat rows + totals) the dashboard lists paginate with.
  if (
    context.transport === "session" ||
    request.nextUrl.searchParams.has("page") ||
    request.nextUrl.searchParams.has("perPage")
  ) {
    const { listGroupsCore } =
      await import("@/lib/api/handlers/groups/handlers");
    return NextResponse.json(
      await listGroupsCore(request, {
        organizationId: context.organizationId,
        actor: actorFromApiKey(context),
      }),
    );
  }
  const query = groupsListQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  // Tenant- and filter-bound: a cursor minted under one filter or org is a 400.
  const cursorInput = resolveForwardCursorInput(query);
  const actor = actorFromApiKey(context);
  const sortKey = buildCursorScope("groups:createdAt", {
    ...actorScopeFields(actor),
    dataroomId: query.dataroomId ?? null,
    isArchived: query.isArchived,
  });
  const { groups } = await listGroups(actor, {
    dataroomId: query.dataroomId,
    isArchived: query.isArchived,
    take: query.limit + 1,
    after: decodeCursor(sortKey, cursorInput, "date"),
  });
  return NextResponse.json(
    cursorPage(
      groups,
      { limit: query.limit, sortKey },
      (group) => ({ at: group.createdAt, id: group.id }),
      toGroup,
    ),
  );
}
