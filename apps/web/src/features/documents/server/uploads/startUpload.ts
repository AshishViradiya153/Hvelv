import "server-only";

import {
  AbortMultipartUploadCommand,
  CreateMultipartUploadCommand,
  PutObjectCommand,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { nanoid } from "nanoid";

import { db } from "@hvelv/db";
import { Upload } from "@hvelv/db/schema";

import { isFileAllowedByExtensions, planExtensions } from "@/features/billing";
import {
  assertUploadSizeAllowed,
  getOrgPlanKey,
} from "@/features/billing/server";
import { partSizes } from "@/features/documents/shared/uploadParts";
import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";
import {
  PART_SIGNED_HEADERS,
  PRESIGN_HOISTABLE_HEADERS,
  PUT_SIGNED_HEADERS,
} from "@/lib/storage/presignHeaders";
import {
  assertOrgSignedUrlAccess,
  getOrgS3,
  withSse,
} from "@/lib/storage/s3Client";
import { buildUploadKey } from "@/lib/storage/s3Key";
import { toFields } from "@/lib/storage/storageTarget";
import { TUS_CREATED_BY_METADATA_KEY } from "@/lib/storage/tusMeta";
import type { JsonObject } from "@/lib/types/jsonValue";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";
import { validateUpload } from "@/lib/utils/upload/uppyLimits";

/** Long enough for a 25 GiB multipart upload on a slow link. */
const UPLOAD_TTL_SEC = 24 * 60 * 60;

/** Presigned URLs are bearer credentials: single PUTs (≤100 MiB) get a short
 * window; the 24h window is reserved for multipart part URLs. */
const PUT_URL_TTL_SEC = 60 * 60;
const PART_URL_TTL_SEC = 24 * 60 * 60;

/** Idempotency replays must not outlive the shortest presigned URL. */
export const UPLOAD_REPLAY_TTL = 30 * 60;

export type UploadTarget = {
  uploadId: string;
  expiresAt: string;
  /** Send exactly these headers with every PUT. */
  headers: Record<string, string>;
  parts: Array<{ partNumber: number; size: number; url: string }>;
};

async function assertAllowed(
  organizationId: string,
  input: { fileName: string; contentType: string; size: number },
): Promise<void> {
  const generic = validateUpload({
    name: input.fileName,
    type: input.contentType,
  });
  if (!generic.valid) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: generic.reason ?? "This file type is not supported",
    });
  }
  await assertUploadSizeAllowed(organizationId, input.size);
  const allowed = planExtensions(await getOrgPlanKey(organizationId));
  if (
    !isFileAllowedByExtensions(
      { name: input.fileName, type: input.contentType },
      allowed,
    )
  ) {
    throw new ApiError({
      code: "exceeded_limit",
      message: "This file type is not available on your plan.",
    });
  }
}

export async function startUpload(args: {
  organizationId: string;
  createdById: string;
  organizationMetadata: string | JsonObject | null;
  fileName: string;
  contentType: string;
  size: number;
}): Promise<UploadTarget> {
  const { organizationId, fileName, size } = args;
  if (!Number.isSafeInteger(size) || size < 0) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid upload size",
    });
  }
  // Same resolver as the stored type: what is signed is what finalize expects.
  const contentType = resolveUploadContentType({
    declaredType: args.contentType,
    fileName,
  });
  await assertAllowed(organizationId, { fileName, contentType, size });

  const { key } = buildUploadKey({
    organizationId,
    organizationMetadata: args.organizationMetadata,
    filename: fileName,
    nanoid,
  });
  const s3 = await getOrgS3(organizationId, key, {
    orgMetadata: args.organizationMetadata,
  });
  const { client, config } = s3;
  const targetFields = toFields(s3.target);
  const sizes = partSizes(size);
  const headers = { "Content-Type": contentType };

  const expiresAt = new Date(Date.now() + UPLOAD_TTL_SEC * 1000);
  let multipartId: string | null = null;
  let parts: UploadTarget["parts"] | undefined;
  let uploadId: string | undefined;

  try {
    // Presigned PUT/UploadPart URLs bypass client.send; guard them explicitly.
    await assertOrgSignedUrlAccess(
      s3.target,
      organizationId,
      new PutObjectCommand({ Bucket: config.bucket, Key: key }),
    );
    if (sizes.length === 1) {
      const url = await getSignedUrl(
        client,
        new PutObjectCommand(
          withSse(
            {
              Bucket: config.bucket,
              Key: key,
              ContentType: contentType,
              ContentLength: size,
            },
            config,
          ),
        ),
        {
          expiresIn: PUT_URL_TTL_SEC,
          signableHeaders: PUT_SIGNED_HEADERS,
          hoistableHeaders: PRESIGN_HOISTABLE_HEADERS,
        },
      );
      parts = [{ partNumber: 1, size, url }];
    } else {
      const created = await client.send(
        new CreateMultipartUploadCommand(
          withSse(
            {
              Bucket: config.bucket,
              Key: key,
              ContentType: contentType,
              // Creator binding stamped at multipart creation (server-side
              // call, no client header needed) so finalize can verify it.
              Metadata: { [TUS_CREATED_BY_METADATA_KEY]: args.createdById },
            },
            config,
          ),
        ),
      );
      if (!created.UploadId) {
        throw new ApiError({
          code: "service_unavailable",
          message: "Storage did not start the upload. Try again.",
        });
      }
      const multipartUploadId = created.UploadId;
      multipartId = multipartUploadId;
      parts = await Promise.all(
        sizes.map(async (partSize, index) => ({
          partNumber: index + 1,
          size: partSize,
          url: await getSignedUrl(
            client,
            new UploadPartCommand({
              Bucket: config.bucket,
              Key: key,
              UploadId: multipartUploadId,
              PartNumber: index + 1,
              ContentLength: partSize,
            }),
            {
              expiresIn: PART_URL_TTL_SEC,
              signableHeaders: PART_SIGNED_HEADERS,
            },
          ),
        })),
      );
    }

    // Finalize trusts only this row, never a client-sent key: a raw key would
    // let a caller adopt bytes that already back another document.
    const [row] = await db
      .insert(Upload)
      .values({
        organizationId,
        key,
        fileName,
        contentType,
        size,
        multipartId,
        ...targetFields,
        createdById: args.createdById,
        expiresAt,
      })
      .returning({ id: Upload.id });
    // Plain INSERT RETURNING always yields the row; no conflict clause here.
    uploadId = defined(row).id;
  } catch (error) {
    // No row means no sweeper will ever find these parts.
    if (multipartId) {
      await client
        .send(
          new AbortMultipartUploadCommand({
            Bucket: config.bucket,
            Key: key,
            UploadId: multipartId,
          }),
        )
        .catch((abortError: unknown) => {
          console.error(
            "Failed to abort orphaned multipart upload:",
            abortError,
          );
        });
    }
    throw error;
  }

  return {
    uploadId,
    // Single-PUT URLs die at PUT_URL_TTL_SEC, well before the Upload row
    // expires; report the URL deadline clients actually depend on.
    expiresAt: (sizes.length === 1
      ? new Date(Date.now() + PUT_URL_TTL_SEC * 1000)
      : expiresAt
    ).toISOString(),
    // Parts carry no Content-Type: only the single PUT signs it.
    headers: multipartId ? {} : headers,
    parts,
  };
}
