import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toVersion } from "@/features/documents/server/api-v1/schema";
import { requireDocumentVersion } from "@/features/documents/server/service/documents.service";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function getDocumentVersionV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const documentId = routeParam(params, "id");
  const versionId = routeParam(params, "versionId");

  const { version } = await requireDocumentVersion(
    actorFromApiKey(context),
    documentId,
    versionId,
  );

  return NextResponse.json({ data: toVersion(version) });
}
