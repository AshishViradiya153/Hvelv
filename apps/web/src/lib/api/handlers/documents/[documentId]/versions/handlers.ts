import { getDocVersions as fetchDocVersions } from "@/features/content/server/queries/documents/docVersions";
import { readPageParams } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/routeParams";

export interface DocVersionsArgs {
  organizationId: string;
}

interface DocumentVersionsRouteParams extends RouteParams {
  documentId: string;
}

export async function getDocVersionsCore(
  request: NextRequest,
  context: DocVersionsArgs,
  params: DocumentVersionsRouteParams,
) {
  const { page, perPage } = readPageParams(request.nextUrl.searchParams);
  const result = await fetchDocVersions({
    documentId: params.documentId,
    organizationId: context.organizationId,
    page,
    perPage,
    sort: request.nextUrl.searchParams.get("sort")?.trim() || undefined,
  });

  return result;
}
