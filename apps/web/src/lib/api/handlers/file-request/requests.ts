import { NextRequest, NextResponse } from "next/server";

import { loadChecklist } from "@/features/datarooms/server/requests/viewerChecklist";
import { assertViewerManage } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { isPublicId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

export async function listRequests(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!isPublicId(linkId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-requests",
      limit: 60,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const auth = await assertViewerManage({
      request,
      linkId,
      operation: "list",
    });
    if (!auth.ok) return auth.response;

    if (auth.link.linkType !== "DATAROOM_LINK" || !auth.link.dataRoomId) {
      throw new ApiError({
        code: "bad_request",
        message: "No request checklist on this link",
      });
    }

    const checklist = await loadChecklist({
      organizationId: auth.link.organizationId,
      dataRoomId: auth.link.dataRoomId,
      linkId,
      viewerId: auth.viewerId,
    });
    return NextResponse.json(checklist);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
