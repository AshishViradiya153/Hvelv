import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { updateViewerBodySchema } from "@hvelv/shared/api/schemas/viewers";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import * as viewers from "@/features/content/server/viewers.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

export async function updateViewerV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const body = updateViewerBodySchema.parse(await readJsonBody(request));
  const viewer = await viewers.updateViewer(actorFromApiKey(context), id, {
    name: body.name,
    isArchived: body.isArchived,
  });
  if (!viewer) {
    throw new ApiError({ code: "not_found", message: "Viewer not found" });
  }
  return NextResponse.json({
    data: {
      id: viewer.id,
      email: viewer.email,
      isArchived: viewer.isArchived,
      createdAt: viewer.createdAt.toISOString(),
      updatedAt: viewer.updatedAt.toISOString(),
    },
  });
}

export async function deleteViewerV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const viewer = await viewers.updateViewer(actorFromApiKey(context), id, {
    isArchived: true,
  });
  if (!viewer) {
    throw new ApiError({ code: "not_found", message: "Viewer not found" });
  }
  return new NextResponse(null, { status: 204 });
}
