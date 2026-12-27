import { streamOrgPreview } from "@/features/documents/server/delivery/orgPreviewStream";

import "server-only";

import { NextRequest } from "next/server";

import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  resolveDocumentForAccess,
  resolveTrashedDoc,
} from "@/lib/api/documentOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function getDocumentPreviewV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const args = {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
  };
  const documentId = routeParam(params, "id");
  const trashedPreview = request.nextUrl.searchParams.get("trashed") === "1";
  const document = trashedPreview
    ? await resolveTrashedDoc(args, documentId)
    : await resolveDocumentForAccess(args, documentId);
  return streamOrgPreview(
    request,
    {
      ...args,
      userEmail: context.userEmail,
      organization: context.organization,
      document,
    },
    documentId,
  );
}
