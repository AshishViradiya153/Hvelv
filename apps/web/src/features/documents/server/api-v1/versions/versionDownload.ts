import "server-only";

import { NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { downloadResponse } from "@/features/documents/server/api-v1/download/downloadResponse";
import { requireDocumentVersion } from "@/features/documents/server/service/documents.service";
import { assertPersonalDownloadOwnership } from "@/lib/api/documentOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function downloadVersionV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const documentId = routeParam(params, "id");
  const versionId = routeParam(params, "versionId");

  const { doc, version } = await requireDocumentVersion(
    actorFromApiKey(context),
    documentId,
    versionId,
  );

  if (request.nextUrl.searchParams.get("space") === "personal") {
    await assertPersonalDownloadOwnership({
      organizationId: context.organizationId,
      userId: context.userId,
      documentId,
    });
  }

  return downloadResponse({
    request,
    context,
    document: { id: doc.id, name: doc.name },
    version,
  });
}
