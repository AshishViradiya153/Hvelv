import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@hvelv/db";

import {
  assertViewerManage,
  submissionReviewBlock,
} from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth";
import { renameOwnedDoc } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionOps";
import { isPublicId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { auditCollectRename } from "@/lib/audit/collectViewerAudit";

export async function handleRenameOwnedDocument(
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
      bucket: "fr-doc-rename",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const body = await readJsonBody(request);
    const parsed = z
      .object({
        name: z
          .string()
          .trim()
          .min(1, "Name is required")
          .max(100, "Name is too long"),
      })
      .safeParse(body);
    if (!parsed.success) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: parsed.error.issues[0]?.message ?? "Invalid name",
      });
    }
    const name = parsed.data.name;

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

    const doc = auth.document;
    if (auth.link.dataRoomId) {
      const block = await submissionReviewBlock(doc.id, "rename");
      if (block) throw block;
    }
    const result = await renameOwnedDoc({
      organizationId: auth.link.organizationId,
      documentId: doc.id,
      name,
      parentId: doc.parentId,
      linkId: auth.link.id,
      viewerId: auth.viewerId,
    });

    if (!result.ok) {
      throw new ApiError({
        code: result.code === "duplicate_name" ? "conflict" : "not_found",
        message: result.message,
      });
    }

    // Rename is audit-only (no owner email), and only when room-dest.
    if (result.renamed) {
      const view = await db.query.View.findFirst({
        columns: { viewerName: true },
        where: { id: auth.viewId, linkId: auth.link.id },
      });
      const viewerName = view?.viewerName?.trim() || null;
      const roomId = auth.link.dataRoomId ?? null;

      auditCollectRename({
        organizationId: auth.link.organizationId,
        linkId: auth.link.id,
        dataRoomId: roomId,
        viewer: {
          id: auth.viewerId,
          email: auth.email,
          name: viewerName,
        },
        viewId: auth.viewId,
        document: { id: doc.id, name: result.name },
        previousName: result.prevName,
        req: request,
      });
    }

    return NextResponse.json({
      ok: true,
      documentId: result.documentId,
      name: result.name,
      previousName: result.prevName,
      renamed: result.renamed,
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
