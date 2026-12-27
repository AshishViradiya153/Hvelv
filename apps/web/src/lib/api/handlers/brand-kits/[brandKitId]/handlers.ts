import { getBrandKit as fetchBrandKit } from "@/features/content/server/queries/shared/brandKit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function getBrandKitV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  const brandKit = await fetchBrandKit({
    brandKitId: routeParam(params, "id"),
    organizationId: context.organizationId,
  });
  if (!brandKit) {
    throw new ApiError({
      code: "not_found",
      message: "Brand kit not found",
    });
  }
  return NextResponse.json({ data: brandKit });
}
