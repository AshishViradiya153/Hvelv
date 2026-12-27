import "server-only";

import { type NextRequest } from "next/server";

import { type ApiKeyContext } from "@/features/auth/server";
import {
  DATAROOM_FIELDS_ALLOWED,
  toDataroom,
} from "@/features/datarooms/server/api-v1/schema";
import { findDataroom } from "@/features/datarooms/server/datarooms.service";
import { expandDataroomEmbeds } from "@/lib/api/expandEmbeds";
import { type RouteParams } from "@/lib/api/routeParams";
import { VERSIONED } from "@/lib/api/rowVersion";
import { getDetailV1 } from "@/lib/api/v1Resource";

export async function getDataroomV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return getDetailV1({
    request,
    context,
    params,
    table: VERSIONED.dataroom,
    notFoundMessage: "Dataroom not found",
    find: (actor, id) => findDataroom(actor, id),
    expandable: ["owner"],
    fieldsAllowed: DATAROOM_FIELDS_ALLOWED,
    expand: expandDataroomEmbeds,
    toEntry: toDataroom,
  });
}
