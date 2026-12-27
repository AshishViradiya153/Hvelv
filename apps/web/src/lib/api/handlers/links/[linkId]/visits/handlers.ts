/* @license Enterprise */

import "server-only";

import type { NextRequest } from "next/server";

import { listLinkVisits } from "@/features/analytics/server/service/analytics.service";
import type { ApiActor } from "@/features/auth/server/api-key/actor";
import {
  parseVisitParams,
  readViewerFilter,
  VERIFIED_VALUE,
} from "@/features/content/shared/tables/params/tableParams";
import { ApiError } from "@/lib/api/errors";

/** Dashboard transport: page-based LinkVisits shape (the v1 route is cursor-based). */
export async function getLinkVisitsCore(
  request: NextRequest,
  context: { actor: ApiActor },
  params: { linkId: string },
) {
  const searchParams = request.nextUrl.searchParams;
  const { page, perPage, since, until } = parseVisitParams(searchParams);
  // Verified filter keeps its per-table URL key (`lvVo_<linkId>`).
  const verifiedOnly = [...searchParams.keys()].some(
    (key) =>
      key.startsWith("lvVo_") && searchParams.get(key) === VERIFIED_VALUE,
  );
  const viewer = readViewerFilter(searchParams);
  const cursor = searchParams.get("cursor")?.trim() || undefined;

  const result = await listLinkVisits(context.actor, params.linkId, {
    page,
    perPage,
    since,
    until,
    verifiedOnly,
    ...(viewer ? { viewer } : {}),
    ...(cursor ? { cursor } : {}),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return result;
}
