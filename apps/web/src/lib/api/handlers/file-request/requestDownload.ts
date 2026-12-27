import { NextRequest, NextResponse } from "next/server";

import { resolveTaskDownload } from "@/features/datarooms/server/requests/taskActions";
import { auditTaskFileDownloaded } from "@/features/datarooms/server/requests/taskAudit";
import { assertViewerManage } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { isPublicId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

export async function downloadRequest(
  request: NextRequest,
  routeContext?: {
    params?: Promise<{ linkId: string; itemId: string }> | undefined;
  },
) {
  try {
    const { linkId, itemId } = (await routeContext?.params) ?? {};
    if (!isPublicId(linkId) || !isPublicId(itemId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-task-download",
      limit: 30,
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
        message: "No tasks on this link",
      });
    }

    const result = await resolveTaskDownload({
      boardItemId: itemId,
      dataRoomId: auth.link.dataRoomId,
      linkId,
      organizationId: auth.link.organizationId,
      viewerId: auth.viewerId,
    });
    if (!result.ok) {
      throw new ApiError({
        code:
          result.code === "request_closed" || result.code === "request_past_due"
            ? "conflict"
            : result.code === "request_not_found" ||
                result.code === "document_missing" ||
                result.code === "not_found"
              ? "not_found"
              : result.code === "forbidden"
                ? "forbidden"
                : "bad_request",
        message: result.message,
      });
    }

    auditTaskFileDownloaded({
      organizationId: auth.link.organizationId,
      dataRoomId: auth.link.dataRoomId,
      linkId,
      boardItemId: result.itemId,
      title: result.title,
      documentId: result.documentId,
      documentName: result.documentName,
      viewer: {
        viewerId: auth.viewerId,
        email: auth.email,
        viewId: auth.viewId,
      },
      req: request,
    });

    return NextResponse.json(
      {
        downloadUrl: result.downloadUrl,
        fileName: result.fileName,
        directDownload: true,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
