import { NextResponse, type NextRequest } from "next/server";

import {
  actorFromApiKey,
  withGateway,
  type ApiKeyContext,
} from "@/features/auth/server";
import { findLink, toLink } from "@/features/links/server";
import { ApiError } from "@/lib/api/errors";
import { retargetLinkDocumentCore } from "@/lib/api/handlers/links/[linkId]/retarget";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

async function retargetV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const linkId = routeParam(params, "id");
  const payload = await retargetLinkDocumentCore(
    request,
    {
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
      linkIds: actor.linkIds,
      dataroomIds: actor.dataroomIds,
      auditUser: {
        id: actor.userId,
        name: null,
        email: context.userEmail,
      },
    },
    { linkId },
  );
  // The legacy session handler returns its snake_case DTO; v1 documents
  // the camelCase link resource plus snake_case retarget extras.
  const updated = await findLink(actor, linkId);
  if (!updated) throw new ApiError({ code: "not_found", message: "Not found" });
  return NextResponse.json({
    ...toLink(updated),
    previous_document_id: payload.previous_document_id,
    cascaded_child_count: payload.cascaded_child_count,
    related_dataroom_ids: payload.related_dataroom_ids,
  });
}

export const POST = withGateway(retargetV1, {
  endpoint: "POST /v1/links/:id/retarget",
  bucket: "links",
  requireIdempotencyKey: true,
});
