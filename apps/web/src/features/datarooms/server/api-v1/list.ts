import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  DATAROOM_FIELDS_ALLOWED,
  toDataroom,
} from "@/features/datarooms/server/api-v1/schema";
import { listDatarooms } from "@/features/datarooms/server/datarooms.service";
import { extendCursorQuery } from "@/lib/api/cursorPage";
import { expandDataroomEmbeds } from "@/lib/api/expandEmbeds";
import { booleanQuery } from "@/lib/api/queryParams";
import { listV1 } from "@/lib/api/v1Resource";

const SORT_KEY = "datarooms:createdAt";

export const listQuerySchema = extendCursorQuery({
  isArchived: booleanQuery.describe("List archived datarooms instead."),
});

export async function listDataroomsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  // Dashboard offset mode: only the session transport returns the
  // offset envelope (fat rows + totals) the dashboard lists paginate with.
  if (context.transport === "session") {
    const { listDataroomsCore } =
      await import("@/lib/api/handlers/datarooms/handlers");
    return NextResponse.json(
      await listDataroomsCore(request, { actor: actorFromApiKey(context) }),
    );
  }
  return listV1({
    request,
    context,
    schema: listQuerySchema,
    expandable: ["owner"],
    fieldsAllowed: DATAROOM_FIELDS_ALLOWED,
    expand: expandDataroomEmbeds,
    sortKey: SORT_KEY,
    list: async (actor, query, page) =>
      (
        await listDatarooms(actor, {
          isArchived: query.isArchived,
          take: page.take,
          after: page.after,
          before: page.before,
          order: page.order,
        })
      ).rooms,
    count: async (actor, query) =>
      (
        await listDatarooms(actor, {
          isArchived: query.isArchived,
          page: 1,
          perPage: 1,
        })
      ).total,
    positionOf: (room) => ({ at: room.createdAt, id: room.id }),
    toEntry: (room) =>
      toDataroom({
        id: room.id,
        name: room.name,
        description: room.description,
        isArchived: room.isArchived,
        enableQA: room.enableQA,
        roomOnlyUploads: room.roomOnlyUploads,
        purposeType: room.purposeType,
        customPurpose: room.customPurpose,
        documentCount: room.documentCount,
        folderCount: room.folderCount,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
      }),
  });
}
