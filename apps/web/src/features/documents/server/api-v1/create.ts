import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  actorFromApiKey,
  assertNotLinkScoped,
  type ApiKeyContext,
} from "@/features/auth/server";
import { toDocument } from "@/features/documents/server/api-v1/schema";
import { createDocument } from "@/features/documents/server/create/createDocument";
import {
  claimUpload,
  consumeClaim,
  releaseClaim,
} from "@/features/documents/server/uploads/claimUpload";
import { ApiError } from "@/lib/api/errors";
import {
  assertUploadFolderInOrg,
  assertUploadTagsInOrg,
} from "@/lib/api/handlers/documents/uploadValidation";
import { readJsonBody } from "@/lib/api/utils";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

export const createDocumentBodySchema = z
  .object({
    uploadId: z.string().min(1).describe("From POST /uploads."),
    name: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .optional()
      .describe("Defaults to the uploaded file name."),
    folderId: z
      .string()
      .min(1)
      .max(100)
      .nullable()
      .optional()
      .describe("Library folder; omit or null for the root."),
    tagIds: z.array(z.string().min(1).max(100)).max(500).optional(),
  })
  .strict();

export async function createDocumentV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertNotLinkScoped(actor, "Link-scoped keys cannot create documents");
  if (actor.dataroomIds) {
    throw new ApiError({
      code: "forbidden",
      message: "Dataroom-scoped keys cannot create library documents",
    });
  }
  const body = createDocumentBodySchema.parse(await readJsonBody(request));
  const folderId = body.folderId ?? null;
  const tagIds = body.tagIds ?? [];
  await Promise.all([
    assertUploadFolderInOrg(context.organizationId, folderId),
    assertUploadTagsInOrg(context.organizationId, tagIds),
  ]);

  const upload = await claimUpload({
    organizationId: context.organizationId,
    uploadId: body.uploadId,
    userId: actor.userId,
  });

  let created: Awaited<ReturnType<typeof createDocument>>;
  try {
    created = await createDocument({
      roomActor: null,
      storageTarget: upload.target,
      documentInput: {
        name: body.name ?? upload.fileName,
        key: upload.key,
        storageType: "S3_PATH",
        contentType: upload.contentType,
        fileSize: upload.size,
      },
      organizationId: context.organizationId,
      ownerId: context.userId,
      actorUserId: context.userId,
      libraryVisible: true,
      tagIds,
      resolvedFolderIds: { folderId, roomFolderId: null },
      onCreated: async (tx) => {
        await consumeClaim(tx, upload);
      },
    });
  } catch (error) {
    // Keep the bytes: a retry (say, with another name) must not re-upload.
    await releaseClaim(upload.id, upload.claimId);
    throw error;
  }

  enqueueWebhooks(context.organizationId, created.dispatch);

  return NextResponse.json(
    {
      data: toDocument({
        id: created.id,
        name: created.name,
        description: created.description,
        type: created.type,
        contentType: created.contentType,
        pageCount: created.pageCount,
        fileSize: created.fileSize,
        downloadOnly: created.downloadOnly,
        isArchived: created.isArchived,
        viewsCount: created.viewCount,
        linksCount: created.linkCount,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      }),
    },
    {
      status: 201,
      headers: { Location: `/api/v1/documents/${created.id}` },
    },
  );
}
