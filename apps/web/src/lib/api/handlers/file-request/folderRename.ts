import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { assertViewerManage } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { getDefaultOwnerId } from "@/features/sharing/server/file-requests/destination/folders/defaultOwnerId";
import { renameViewerFolderRow } from "@/features/sharing/server/file-requests/destination/folders/viewerFolders";
import { collectDestFromLink } from "@/features/sharing/server/file-requests/destination/targets/linkDestination";
import { isPublicId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { auditCollectFolderRenamed } from "@/lib/audit/collectViewerAudit";

export async function handleRenameViewerFolder(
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
      bucket: "fr-folder-rename",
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

    const body = await readJsonBody(request);
    const parsed = z
      .object({ name: z.string().trim().min(1).max(100) })
      .safeParse(body);
    if (!parsed.success) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Folder name is required",
      });
    }
    const name = parsed.data.name;

    const { dataRoomId, destinationFolderId } = dest;
    const actorUserId = await getDefaultOwnerId(auth.link.organizationId);

    const renamed = await renameViewerFolderRow({
      organizationId: auth.link.organizationId,
      viewerId: auth.viewerId,
      actorUserId,
      folderId,
      name,
      destinationFolderId,
      dataRoomId,
    });
    auditCollectFolderRenamed({
      organizationId: auth.link.organizationId,
      linkId: auth.link.id,
      dataRoomId,
      viewer: { id: auth.viewerId, email: auth.email },
      viewId: auth.viewId,
      folder: { id: renamed.id, name: renamed.name },
      previousName: renamed.previousName,
      req: request,
    });
    return NextResponse.json({ ok: true, folder: renamed });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
