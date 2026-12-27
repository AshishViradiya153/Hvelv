import { NextRequest, NextResponse } from "next/server";

import {
  assertViewerManage,
  submissionReviewBlock,
} from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { moveOwnedDoc } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionOps";
import { collectDestFromLink } from "@/features/sharing/server/file-requests/destination/targets/linkDestination";
import { nestedFolderOk } from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope";
import {
  isPublicId,
  parseParentInput,
} from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { auditCollectMove } from "@/lib/audit/collectViewerAudit";

export async function handleMoveOwnedDocument(
  request: NextRequest,
  routeContext?: {
    params?: Promise<{ linkId: string; documentId: string }> | undefined;
  },
) {
  try {
    const { linkId, documentId } = (await routeContext?.params) ?? {};
    if (!isPublicId(linkId) || !isPublicId(documentId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-doc-move",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const body = await readJsonBody(request);
    const targetParentId = parseParentInput(
      body["targetParentId"] ?? body["parentId"],
    );
    if (targetParentId === undefined) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid target folder",
      });
    }

    // Rename-level auth (ownership); move is a normal manage op for owners.
    const auth = await assertViewerManage({
      request,
      linkId,
      operation: "rename",
      documentId,
    });
    if (!auth.ok) return auth.response;
    if (!auth.document) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }

    if (auth.link.dataRoomId) {
      const block = await submissionReviewBlock(auth.document.id, "move");
      if (block) throw block;
    }

    const dest = collectDestFromLink(auth.link);
    const dataRoomId = dest.dataRoomId;
    const destinationFolderId = dest.destinationFolderId;
    if (
      !nestedFolderOk({
        targetParentId,
        destinationFolderId,
        viewerFolderUploadEnabled: dest.viewerFolderUploadEnabled,
      })
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "Folder uploads are not enabled for this link.",
      });
    }

    const result = await moveOwnedDoc({
      organizationId: auth.link.organizationId,
      linkId: auth.link.id,
      viewerId: auth.viewerId,
      documentId: auth.document.id,
      targetParentId: targetParentId ?? null,
      dataRoomId,
      destinationFolderId,
    });
    if (!result.ok) {
      throw new ApiError({
        code: result.code === "not_found" ? "not_found" : "bad_request",
        message: result.message,
      });
    }
    if (auth.document.parentId !== result.parentId)
      auditCollectMove({
        organizationId: auth.link.organizationId,
        linkId: auth.link.id,
        dataRoomId,
        viewer: { id: auth.viewerId, email: auth.email },
        viewId: auth.viewId,
        document: { id: auth.document.id, name: auth.document.name },
        targetParentId: result.parentId,
        req: request,
      });
    return NextResponse.json({
      ok: true,
      documentId: auth.document.id,
      parentId: result.parentId,
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
