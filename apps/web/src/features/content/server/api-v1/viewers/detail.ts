import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toViewerDetail } from "@/features/content/server/api-v1/viewers/schema";
import { findViewer } from "@/features/content/server/viewers.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function getViewerV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const viewer = await findViewer(actorFromApiKey(context), id);
  if (!viewer) {
    throw new ApiError({ code: "not_found", message: "Viewer not found" });
  }
  return NextResponse.json({ data: toViewerDetail(viewer) });
}
