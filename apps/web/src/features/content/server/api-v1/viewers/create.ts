import "server-only";

import { type NextRequest } from "next/server";

import { createViewerBodySchema } from "@hvelv/shared/api/schemas/viewers";

import {
  actorFromApiKey,
  assertNotLinkScoped,
  type ApiKeyContext,
} from "@/features/auth/server";
import { toViewerDetail } from "@/features/content/server/api-v1/viewers/schema";
import { createViewer } from "@/features/content/server/viewers.service";
import { ApiError } from "@/lib/api/errors";
import { createV1 } from "@/lib/api/v1Resource";

export async function createViewerV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertNotLinkScoped(actor, "Link-scoped keys cannot create viewers");
  return createV1({
    request,
    schema: createViewerBodySchema,
    location: (row) => `/api/v1/viewers/${row.id}`,
    toEntry: toViewerDetail,
    create: async (body) => {
      const viewer = await createViewer(actor, body);
      if (!viewer) {
        throw new ApiError({
          code: "internal_server_error",
          message: "Viewer creation failed",
        });
      }
      return viewer;
    },
  });
}
