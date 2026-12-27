import "server-only";

import { NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { downloadResponse } from "@/features/documents/server/api-v1/download/downloadResponse";
import { findDocument } from "@/features/documents/server/service/documents.service";
import { getOrgDocVersion } from "@/features/documents/server/versions/orgDocVersion";
import { assertPersonalDownloadOwnership } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function downloadDocumentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const documentId = routeParam(params, "id");

  const doc = await findDocument(actorFromApiKey(context), documentId);
  if (!doc) {
    throw new ApiError({
      code: "not_found",
      message: "Not found",
    });
  }

  if (request.nextUrl.searchParams.get("space") === "personal") {
    await assertPersonalDownloadOwnership({
      organizationId: context.organizationId,
      userId: context.userId,
      documentId,
    });
  }

  const { document, version } = await getOrgDocVersion({
    documentId,
    organizationId: context.organizationId,
    document: { id: doc.id, name: doc.name },
  });

  return downloadResponse({ request, context, document, version });
}
