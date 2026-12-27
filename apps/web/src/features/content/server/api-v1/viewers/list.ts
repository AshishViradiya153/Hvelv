import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { viewersListQuerySchema } from "@hvelv/shared/api/schemas/viewers";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toViewer } from "@/features/content/server/api-v1/viewers/schema";
import { listViewers } from "@/features/content/server/viewers.service";
import { listV1 } from "@/lib/api/v1Resource";

const SORT_KEY = "viewers:createdAt";

export async function listViewersV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  if (context.transport === "session") {
    const { listViewersCore } =
      await import("@/lib/api/handlers/viewers/handlers");
    const actor = actorFromApiKey(context);
    return NextResponse.json({
      data: await listViewersCore(request, {
        organizationTimezone: context.organization.timezone,
        actor,
      }),
    });
  }
  return listV1({
    request,
    context,
    schema: viewersListQuerySchema,
    sortKey: SORT_KEY,
    list: async (actor, query, page) =>
      (
        await listViewers(actor, {
          search: query.search,
          dataroomId: query.dataroomId,
          take: page.take,
          after: page.after,
          before: page.before,
          order: page.order,
        })
      ).viewers,
    count: async (actor, query) =>
      (
        await listViewers(actor, {
          search: query.search,
          dataroomId: query.dataroomId,
          page: 1,
          perPage: 1,
        })
      ).total,
    positionOf: (viewer) => ({ at: viewer.createdAt, id: viewer.id }),
    toEntry: toViewer,
  });
}
