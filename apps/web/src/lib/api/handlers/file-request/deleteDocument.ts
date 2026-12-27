import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import {
  assertViewerManage,
  loadOwnedDoc,
  submissionReviewBlock,
} from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { trashOwnedDoc } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionOps";
import { isPublicId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { requestId } from "@/lib/api/utils";
import { auditCollectDelete } from "@/lib/audit/collectViewerAudit";
import { trackLinkUploadNotify } from "@/lib/emails/uploadBatch";

export async function handleDeleteOwnedDocument(
  request: NextRequest,
  routeContext?: { params?: Promise<RouteParams> | undefined },
) {
  try {
    const params = (await routeContext?.params) ?? {};
    const linkId = routeParam(params, "linkId");
    const documentId = routeParam(params, "documentId");
    if (!isPublicId(linkId) || !isPublicId(documentId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-doc-delete",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const auth = await assertViewerManage({
      request,
      linkId,
      operation: "delete",
      documentId,
    });
    if (!auth.ok) return auth.response;
    if (!auth.document) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }

    const doc = auth.document;
    const dataRoomId = auth.link.dataRoomId ?? null;
    if (dataRoomId) {
      const block = await submissionReviewBlock(doc.id, "delete");
      if (block) throw block;
    }
    const trashed = await trashOwnedDoc({
      organizationId: auth.link.organizationId,
      linkId: auth.link.id,
      viewerId: auth.viewerId,
      documentId: doc.id,
    });

    if (!trashed) {
      const stillActive = await loadOwnedDoc(
        auth.link,
        auth.viewerId,
        doc.id,
        dataRoomId,
      );
      if (stillActive) {
        throw new ApiError({
          code: "internal_server_error",
          message: "Failed to delete file",
        });
      }
      return NextResponse.json({ ok: true, documentId: doc.id });
    }

    const view = await db.query.View.findFirst({
      columns: { viewerName: true },
      where: { id: auth.viewId, linkId: auth.link.id },
    });
    const viewerName = view?.viewerName?.trim() || null;

    auditCollectDelete({
      organizationId: auth.link.organizationId,
      linkId: auth.link.id,
      dataRoomId,
      viewer: {
        id: auth.viewerId,
        email: auth.email,
        name: viewerName,
      },
      viewId: auth.viewId,
      document: { id: doc.id, name: doc.name },
      req: request,
    });

    waitUntil(
      trackLinkUploadNotify({
        enableNotification: auth.link.enableNotification,
        linkId: auth.link.id,
        organizationId: auth.link.organizationId,
        batchId: `delete-${doc.id}`,
        documentId: doc.id,
        documentName: doc.name,
        viewerEmail: auth.email,
        viewerName,
        operation: "delete",
      }).catch((error: unknown) => {
        console.error("Failed to track delete notification:", error);
      }),
    );

    return NextResponse.json({ ok: true, documentId: doc.id });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
