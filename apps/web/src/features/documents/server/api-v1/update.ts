import "server-only";

import { type NextRequest } from "next/server";

import { updateDocumentSchema } from "@hvelv/shared/api/schemas/v1-writes";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toDocument } from "@/features/documents/server/api-v1/schema";
import { updateDocument } from "@/features/documents/server/service/documents.service";
import {
  bodyHasParentId,
  pickParentIdFromBody,
} from "@/lib/api/placementParams";
import { type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { updateV1 } from "@/lib/api/v1Resource";

/** Full placement parity with the dashboard update contract (shared schema + mapping). */
export const updateDocumentBodySchema = updateDocumentSchema;

export async function updateDocumentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return updateV1({
    request,
    params,
    schema: updateDocumentBodySchema,
    notFoundMessage: "Not found",
    update: (id, body) => {
      const placementParent = bodyHasParentId(body)
        ? pickParentIdFromBody(body)
        : undefined;
      return updateDocument(
        actorFromApiKey(context),
        id,
        {
          name: body.name,
          downloadOnly: body.download_only,
          folderId: placementParent,
          tagIds: body.tag_ids,
        },
        undefined,
        ifMatchVersion(request),
      );
    },
    toEntry: toDocument,
  });
}
