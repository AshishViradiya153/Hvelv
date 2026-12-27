import "server-only";

import { type NextRequest } from "next/server";

import { updateDataroomSchema } from "@hvelv/shared/api/schemas/v1-writes";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toDataroom } from "@/features/datarooms/server/api-v1/schema";
import { updateDataroom } from "@/features/datarooms/server/datarooms.service";
import { type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { updateV1 } from "@/lib/api/v1Resource";

/** Full parity with the dashboard update contract (shared schema). */
export const updateDataroomBodySchema = updateDataroomSchema;

export async function updateDataroomV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return updateV1({
    request,
    params,
    schema: updateDataroomBodySchema,
    notFoundMessage: "Dataroom not found",
    update: (id, body) =>
      updateDataroom(
        actorFromApiKey(context),
        id,
        {
          name: body.name,
          description: body.description,
          isArchived: body.is_archived,
          enableQA: body.enable_qa,
          roomOnlyUploads: body.room_only_uploads,
          purposeType: body.purpose_type,
          customPurpose: body.custom_purpose,
        },
        ifMatchVersion(request),
      ),
    toEntry: toDataroom,
  });
}
