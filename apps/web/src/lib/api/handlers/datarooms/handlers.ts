import "server-only";

import { NextRequest } from "next/server";

import {
  readOptionalPageParams,
  readTagIds,
} from "@/features/content/shared/tables/params/tableParams";
import * as datarooms from "@/features/datarooms/server/datarooms.service";
import { listEnvelope } from "@/lib/api/listEnvelope";
import { assertValidTagIdParams } from "@/lib/api/placementParams";

export async function listDataroomsCore(
  request: NextRequest,
  context: { actor: import("@/features/auth/server/api-key/actor").ApiActor },
) {
  const searchParams = request.nextUrl.searchParams;
  const isArchivedParam = searchParams.get("isArchived");
  const isArchived = isArchivedParam === "true";
  const pagination = readOptionalPageParams(searchParams);
  assertValidTagIdParams(searchParams);

  const { rooms, total } = await datarooms.listDatarooms(context.actor, {
    isArchived,
    ...pagination,
    tagIds: readTagIds(searchParams),
  });

  return listEnvelope(rooms, total, pagination);
}
