import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertNotLinkScoped,
  type ApiKeyContext,
} from "@/features/auth/server";
import { findDocument } from "@/features/documents/server/service/documents.service";
import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export const versionsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    perPage: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
  })
  .strict();

export async function listDocumentVersionsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const documentId = routeParam(params, "id");
  const actor = actorFromApiKey(context);

  // One response shape for every transport; only authorization differs.
  if (context.transport === "session") {
    await resolveDocumentForAccess(
      {
        organizationId: context.organizationId,
        userId: asUserId(actor.userId),
        role: actor.role,
      },
      documentId,
    );
  } else {
    assertNotLinkScoped(
      actor,
      "Link-scoped keys cannot list document versions",
    );
    if (!(await findDocument(actor, documentId))) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
  }

  const { getDocVersionsCore } =
    await import("@/lib/api/handlers/documents/[documentId]/versions/handlers");
  return NextResponse.json({
    data: await getDocVersionsCore(
      request,
      { organizationId: context.organizationId },
      { documentId },
    ),
  });
}
