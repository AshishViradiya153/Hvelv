import "server-only";

import type { NextRequest } from "next/server";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import {
  authorizeAssetRequest,
  type AssetAuth,
} from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";

/** Viewer surface: requires a link session for the room; shared by question list and answers. */
export async function authorizePublishedQa(
  request: NextRequest,
  dataroomId: string,
): Promise<AssetAuth> {
  const linkId = request.nextUrl.searchParams.get("linkId");
  if (!linkId) {
    throw new ApiError({
      code: "bad_request",
      message: "linkId parameter is required",
    });
  }

  const authorized = await authorizeAssetRequest({
    request,
    linkId,
    document: null,
  });
  if (!authorized.ok) return authorized;

  if (authorized.link.dataRoomId !== dataroomId) {
    throw new ApiError({ code: "unauthorized", message: "Unauthorized" });
  }

  if (
    authorized.view?.dataRoomId &&
    authorized.view.dataRoomId !== dataroomId
  ) {
    throw new ApiError({ code: "unauthorized", message: "Unauthorized" });
  }

  // Room flags were checked at creation; re-assert so downgrade hides the FAQ.
  const room = await db.query.dataRoom.findFirst({
    columns: { enableQA: true, isArchived: true },
    where: {
      id: dataroomId,
      organizationId: authorized.organizationId,
    },
  });
  if (
    !room?.enableQA ||
    room.isArchived ||
    !(await featureAllowed(authorized.organizationId, "qa"))
  ) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          code: "not_found",
          message: "Q&A is not available for this data room.",
        }),
      ),
    };
  }

  return authorized;
}
