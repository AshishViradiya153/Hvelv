import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toDocument } from "@/features/documents/server/api-v1/schema";
import {
  restoreLibraryDocument,
  trashLibraryDocument,
} from "@/features/documents/server/service/documents.lifecycle";
import { findDocument } from "@/features/documents/server/service/documents.service";
import { resolveTrashedDoc } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

/** Library management is full-access only: room- and link-narrowed keys cannot trash or restore. */
function assertFullAccess(actor: {
  linkIds?: string[] | null | undefined;
  dataroomIds?: string[] | null | undefined;
}) {
  if (actor.linkIds || actor.dataroomIds) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
}

export async function trashDocumentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertFullAccess(actor);
  const id = routeParam(params, "id");
  // 404 masks both missing and out-of-scope documents; the row check doubles as the org gate.
  const existing = await findDocument(actor, id);
  if (!existing) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  const ifMatch = ifMatchVersion(request);
  const dispatches = await trashLibraryDocument(
    { organizationId: context.organizationId, userId: context.userId },
    id,
    ifMatch,
  );
  enqueueWebhooks(context.organizationId, dispatches);
  return new NextResponse(null, { status: 204 });
}

export async function restoreDocumentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertFullAccess(actor);
  const id = routeParam(params, "id");
  const ifMatch = ifMatchVersion(request);
  // placement rules apply BEFORE the mutation, not just on the re-read.
  await resolveTrashedDoc(
    {
      organizationId: context.organizationId,
      userId: context.userId,
      role: actor.role,
    },
    id,
  );
  // The API shape carries view/link counts, so the response is a fresh findDocument
  // read; the transaction-produced row lacks them.
  const { dispatch } = await restoreLibraryDocument(
    { organizationId: context.organizationId, userId: context.userId },
    id,
    ifMatch,
  );
  enqueueWebhooks(context.organizationId, dispatch);
  const restored = await findDocument(actor, id);
  if (!restored) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to restore document",
    });
  }
  return NextResponse.json({ data: toDocument(restored) });
}
