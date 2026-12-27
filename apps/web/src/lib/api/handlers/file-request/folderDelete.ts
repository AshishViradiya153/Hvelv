import { NextRequest, NextResponse } from "next/server";

import { assertViewerManage } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { getDefaultOwnerId } from "@/features/sharing/server/file-requests/destination/folders/defaultOwnerId";
import { trashViewerFolderRow } from "@/features/sharing/server/file-requests/destination/folders/viewerFolders";
import { collectDestFromLink } from "@/features/sharing/server/file-requests/destination/targets/linkDestination";
import { isPublicId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { auditCollectFolderTrashed } from "@/lib/audit/collectViewerAudit";

export async function handleDeleteViewerFolder(
  request: NextRequest,
  routeContext?: {
    params?: Promise<{ linkId: string; folderId: string }> | undefined;
  },
) {
  try {
    const { linkId, folderId } = (await routeContext?.params) ?? {};
    if (!isPublicId(linkId) || !isPublicId(folderId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-folder-delete",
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

    const dest = collectDestFromLink(auth.link);
    if (!dest.viewerFolderUploadEnabled) {
      throw new ApiError({
        code: "forbidden",
        message: "Folder management is not enabled for this link.",
      });
    }

    const { dataRoomId, destinationFolderId } = dest;
    const actorUserId = await getDefaultOwnerId(auth.link.organizationId);

    const trashed = await trashViewerFolderRow({
      organizationId: auth.link.organizationId,
      viewerId: auth.viewerId,
      actorUserId,
      folderId,
      destinationFolderId,
      dataRoomId,
    });
    auditCollectFolderTrashed({
      organizationId: auth.link.organizationId,
      linkId: auth.link.id,
      dataRoomId,
      viewer: { id: auth.viewerId, email: auth.email },
      viewId: auth.viewId,
      folder: { id: trashed.id, name: trashed.name },
      req: request,
    });
    return NextResponse.json({ ok: true, folderId: trashed.id });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
