import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  actorFromApiKey,
  assertNotLinkScoped,
  type ApiKeyContext,
} from "@/features/auth/server";
import { startUpload } from "@/features/documents/server/uploads/startUpload";
import { ApiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/utils";

export const createUploadBodySchema = z
  .object({
    fileName: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .describe("File name with extension; becomes the default document name."),
    contentType: z.string().trim().min(1).max(255).describe("MIME type."),
    size: z
      .number()
      .int()
      .min(1)
      .describe("Exact size in bytes. Storage rejects any other length."),
  })
  .strict();

export const uploadTargetSchema = z.object({
  uploadId: z
    .string()
    .describe("Pass to POST /documents or POST /documents/{id}/versions."),
  expiresAt: z.string().describe("The uploadId and part URLs stop working."),
  headers: z
    .record(z.string(), z.string())
    .describe("Send exactly these headers with every PUT."),
  parts: z
    .array(
      z.object({
        partNumber: z.number().int(),
        size: z.number().int().describe("Exact bytes for this part."),
        url: z.string().describe("Presigned PUT URL."),
      }),
    )
    .describe(
      "PUT each byte range to its URL in any order; one part for files up to 100 MiB.",
    ),
});

export async function createUploadV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertNotLinkScoped(actor, "Link-scoped keys cannot upload files");
  if (actor.dataroomIds) {
    throw new ApiError({
      code: "forbidden",
      message: "Dataroom-scoped keys cannot upload library files",
    });
  }
  const body = createUploadBodySchema.parse(await readJsonBody(request));
  const target = await startUpload({
    organizationId: context.organizationId,
    createdById: context.userId,
    organizationMetadata: context.organization.metadata,
    fileName: body.fileName,
    contentType: body.contentType,
    size: body.size,
  });
  return NextResponse.json({ data: target }, { status: 201 });
}
