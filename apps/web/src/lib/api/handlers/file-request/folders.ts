import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { assertViewerManage } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { getDefaultOwnerId } from "@/features/sharing/server/file-requests/destination/folders/defaultOwnerId";
import {
  createdFolderListRow,
  createViewerFolderRow,
  listViewerFolders,
} from "@/features/sharing/server/file-requests/destination/folders/viewerFolders";
import { collectDestFromLink } from "@/features/sharing/server/file-requests/destination/targets/linkDestination";
import { FOLDER_NAME_MAX } from "@/features/sharing/shared/file-requests/destination/folders/fileName";
import {
  isPublicId,
  parseParentInput,
} from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { auditCollectFolderCreated } from "@/lib/audit/collectViewerAudit";

export async function handleFileRequestFolders(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    // Reject malformed ids before rate-limit/auth work.
    if (!isPublicId(linkId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-folders",
      limit: 60,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    if (request.method === "GET") {
      const auth = await assertViewerManage({
        request,
        linkId,
        operation: "list",
      });
      if (!auth.ok) return auth.response;
      const dest = collectDestFromLink(auth.link);
      const { dataRoomId, destinationFolderId } = dest;
      const folders = await listViewerFolders({
        organizationId: auth.link.organizationId,
        linkId: auth.link.id,
        viewerId: auth.viewerId,
        destinationFolderId,
        dataRoomId,
      });
      // Return gate+scope on GET so clients need not fail a POST to discover them.
      return NextResponse.json({
        folders,
        viewerFolderUploadEnabled: Boolean(dest.viewerFolderUploadEnabled),
        destinationFolderId,
        dataRoomId,
      });
    }

    // Folder creation is part of uploading: list-auth + link gate suffice
    // (no manage perms / OTP required).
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
        message: "Folder creation is not enabled for this link.",
      });
    }
    const body = await readJsonBody(request).catch(() => null);
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(FOLDER_NAME_MAX),
        parentId: z.string().min(1).max(64).nullish(),
      })
      .safeParse(body);
    if (!parsed.success) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Invalid folder name",
      });
    }
    const { dataRoomId, destinationFolderId } = dest;

    const parentId = parseParentInput(parsed.data.parentId);
    if (parentId === undefined) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid parent folder",
      });
    }

    const structuralActor = await getDefaultOwnerId(auth.link.organizationId);
    const created = await createViewerFolderRow({
      organizationId: auth.link.organizationId,
      viewerId: auth.viewerId,
      actorUserId: structuralActor,
      name: parsed.data.name,
      parentId,
      destinationFolderId,
      dataRoomId,
    });
    const folder = await createdFolderListRow({
      id: created.id,
      name: created.name,
      parentId: created.parentId,
      organizationId: auth.link.organizationId,
      destinationFolderId,
      dataRoomId,
    });
    auditCollectFolderCreated({
      organizationId: auth.link.organizationId,
      linkId: auth.link.id,
      dataRoomId,
      viewer: { id: auth.viewerId, email: auth.email },
      viewId: auth.viewId,
      folder: {
        id: created.id,
        name: created.name,
        parentId: created.parentId,
      },
      req: request,
    });
    return NextResponse.json({ folder }, { status: 201 });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
