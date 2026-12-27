import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  actorFromApiKey,
  assertNotLinkScoped,
  type ApiKeyContext,
} from "@/features/auth/server";
import { toVersion } from "@/features/documents/server/api-v1/schema";
import { dataroomIdsForDocument } from "@/features/documents/server/placement/roomPlacements";
import {
  findDocument,
  requireDocumentVersion,
} from "@/features/documents/server/service/documents.service";
import {
  claimUpload,
  consumeClaim,
  releaseClaim,
} from "@/features/documents/server/uploads/claimUpload";
import { addDocumentVersionCore } from "@/features/documents/server/versions/addDocumentVersion";
import { validateVersionSameCategory } from "@/features/documents/shared/versions/versionUploadRules.ts";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { resolveAuditUser } from "@/lib/audit/auditActor";
import { auditVersionUploaded } from "@/lib/audit/dataroomAdminAudit";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

export const addVersionBodySchema = z
  .object({
    uploadId: z.string().min(1).describe("From POST /uploads."),
    versionName: z.string().trim().min(1).max(255).optional(),
  })
  .strict();

export async function addDocumentVersionV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const documentId = routeParam(params, "id");
  const actor = actorFromApiKey(context);
  assertNotLinkScoped(actor, "Link-scoped keys cannot add versions");
  const body = addVersionBodySchema.parse(await readJsonBody(request));

  const doc = await findDocument(actor, documentId);
  if (!doc) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }

  const upload = await claimUpload({
    organizationId: context.organizationId,
    uploadId: body.uploadId,
    userId: actor.userId,
  });

  let created: Awaited<ReturnType<typeof addDocumentVersionCore>>;
  try {
    const category = validateVersionSameCategory(
      { contentType: doc.contentType },
      upload.contentType,
      await serverMsgTranslator(),
    );
    if (!category.ok) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: category.message,
      });
    }
    created = await addDocumentVersionCore({
      documentId,
      organizationId: context.organizationId,
      createdById: context.userId,
      key: upload.key,
      contentType: upload.contentType,
      fileSize: upload.size,
      versionName: body.versionName ?? null,
      originalFileName: upload.fileName,
      makePrimary: true,
      actorRole: actor.role,
      storageTarget: upload.target,
      onCreated: async (tx) => {
        await consumeClaim(tx, upload);
      },
      onReused: async (tx) => {
        await consumeClaim(tx, upload);
      },
    });
  } catch (error) {
    await releaseClaim(upload.id, upload.claimId);
    throw error;
  }

  const { version } = await requireDocumentVersion(
    actor,
    documentId,
    created.id,
    doc,
  );

  const [auditUser, roomIds] = await Promise.all([
    resolveAuditUser(context.userId),
    dataroomIdsForDocument(documentId, context.organizationId),
  ]);
  const auditCtx = {
    organizationId: context.organizationId,
    user: auditUser,
    document: { id: documentId, name: doc.name },
    versionNumber: created.versionNumber,
  };
  if (roomIds.length === 0) {
    auditVersionUploaded({ ...auditCtx, dataRoomId: "" });
  } else {
    for (const dataRoomId of roomIds) {
      auditVersionUploaded({ ...auditCtx, dataRoomId });
    }
  }
  return NextResponse.json(
    { data: toVersion(version) },
    {
      status: 201,
      headers: {
        Location: `/api/v1/documents/${documentId}/versions/${created.id}`,
      },
    },
  );
}
