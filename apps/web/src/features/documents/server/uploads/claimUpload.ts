import "server-only";

import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import {
  CompleteMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListPartsCommand,
  type Part,
} from "@aws-sdk/client-s3";

import { and, db, eq, gt, isNull, lt, or, type DbOrTx } from "@hvelv/db";
import { Upload } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";

import { uploadAlreadyUsed } from "@/features/documents/server/uploads/assertKeyUnclaimed";
import { ApiError } from "@/lib/api/errors";
import { copyObjectIntoHvelvPrefix } from "@/lib/storage/import/copyObject";
import { isObjectReferenced } from "@/lib/storage/isObjectReferenced";
import { getOrgS3, type OrgS3 } from "@/lib/storage/s3Client";
import { fromFields } from "@/lib/storage/storageTarget";
import { resolveStoredSize } from "@/lib/storage/storedSize";
import { TUS_CREATED_BY_METADATA_KEY } from "@/lib/storage/tusMeta";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";

/** What `resolveUploadContentType` reads to sniff a type. */
const SNIFF_BYTES = 4096;

/** A claim is a lease; an expired claim whose bytes back nothing may be re-claimed. */
const CLAIM_LEASE_MS = 10 * 60 * 1000;

/** S3 allows at most 10,000 parts, 1,000 per ListParts page. */
const S3_MAX_PARTS = 10_000;
const LIST_PARTS_PAGE_SIZE = 1_000;
const MAX_LIST_PARTS_PAGES = Math.ceil(S3_MAX_PARTS / LIST_PARTS_PAGE_SIZE) + 1;

export type ClaimedUpload = {
  id: string;
  key: string;
  size: number;
  contentType: string;
  fileName: string;
  target: StorageTarget;
  /** Fencing token: consume in the finalize transaction, release on failure. */
  claimId: string;
};

function statusOf(error: unknown): number | undefined {
  return (
    error as {
      $metadata?: { httpStatusCode?: number | undefined } | undefined;
    } | null
  )?.$metadata?.httpStatusCode;
}

const unprocessable = (message: string) =>
  new ApiError({ code: "unprocessable_entity", message });

async function listParts(
  { client, config }: OrgS3,
  key: string,
  multipartId: string,
): Promise<Part[]> {
  const parts: Part[] = [];
  let marker: string | undefined;
  // A customer-controlled endpoint can keep returning `IsTruncated`, so the
  // walk must be bounded regardless of what it claims.
  for (let page = 0; page < MAX_LIST_PARTS_PAGES; page++) {
    const result = await client.send(
      new ListPartsCommand({
        Bucket: config.bucket,
        Key: key,
        UploadId: multipartId,
        PartNumberMarker: marker,
        MaxParts: LIST_PARTS_PAGE_SIZE,
      }),
    );
    parts.push(...(result.Parts ?? []));
    if (parts.length > S3_MAX_PARTS) {
      throw unprocessable("Too many parts in the multipart upload.");
    }
    if (!result.IsTruncated) return parts;
    const next = result.NextPartNumberMarker;
    if (!next || !/^\d+$/.test(next) || Number(next) <= Number(marker ?? "0")) {
      throw unprocessable("Malformed ListParts response from storage.");
    }
    marker = next;
  }
  throw unprocessable("Too many parts in the multipart upload.");
}

/** Server-side completion: the ETags come from storage, not the client. */
async function completeMultipart(
  s3: OrgS3,
  key: string,
  multipartId: string,
  size: number,
): Promise<void> {
  let parts: Part[];
  try {
    parts = await listParts(s3, key, multipartId);
  } catch (error) {
    if (statusOf(error) === 404) return;
    throw error;
  }
  const received = parts.reduce((sum, part) => sum + (part.Size ?? 0), 0);
  if (received !== size) {
    throw unprocessable(
      `Received ${received} of ${size} bytes. Upload every part before finalizing.`,
    );
  }
  await s3.client.send(
    new CompleteMultipartUploadCommand({
      Bucket: s3.config.bucket,
      Key: key,
      UploadId: multipartId,
      MultipartUpload: {
        Parts: parts
          .sort((a, b) => (a.PartNumber ?? 0) - (b.PartNumber ?? 0))
          .map((part) => ({ PartNumber: part.PartNumber, ETag: part.ETag })),
      },
    }),
  );
}

async function storedSize(
  s3: OrgS3,
  organizationId: string,
  key: string,
): Promise<number> {
  try {
    return await resolveStoredSize({
      organizationId,
      storageType: "S3_PATH",
      key,
      s3,
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_found") {
      throw unprocessable("The file has not been uploaded yet.");
    }
    throw error;
  }
}

async function sniffHead(s3: OrgS3, key: string): Promise<Uint8Array> {
  const object = await s3.client.send(
    new GetObjectCommand({
      Bucket: s3.config.bucket,
      Key: key,
      Range: `bytes=0-${SNIFF_BYTES - 1}`,
    }),
  );
  if (!object.Body) return new Uint8Array(0);
  if (object.Body instanceof Uint8Array) {
    return object.Body.subarray(0, SNIFF_BYTES);
  }
  const readable =
    object.Body instanceof Readable
      ? object.Body
      : Readable.from(object.Body as AsyncIterable<Uint8Array>);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for await (const chunk of readable) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const remaining = SNIFF_BYTES - total;
      if (remaining <= 0) break;
      const bytes = buf.subarray(0, remaining);
      chunks.push(bytes);
      total += bytes.length;
      if (total >= SNIFF_BYTES) break;
    }
    return Buffer.concat(chunks, total);
  } finally {
    readable.destroy();
  }
}

export async function claimUpload(args: {
  organizationId: string;
  uploadId: string;
  userId?: string | undefined;
}): Promise<ClaimedUpload> {
  const [upload] = await db
    .select()
    .from(Upload)
    .where(
      and(
        eq(Upload.id, args.uploadId),
        eq(Upload.organizationId, args.organizationId),
      ),
    );
  if (!upload) {
    throw new ApiError({ code: "not_found", message: "Upload not found" });
  }
  if (args.userId && upload.createdById && upload.createdById !== args.userId) {
    throw new ApiError({ code: "not_found", message: "Upload not found" });
  }
  if (upload.consumedAt) throw uploadAlreadyUsed();
  const leaseStart = new Date(Date.now() - CLAIM_LEASE_MS);
  if (upload.claimedAt) {
    const crashed =
      upload.claimedAt < leaseStart &&
      !(await isObjectReferenced(args.organizationId, upload.key));
    if (!crashed) throw uploadAlreadyUsed();
  }
  if (upload.expiresAt.getTime() <= Date.now()) {
    throw unprocessable("This upload has expired. Start a new upload.");
  }

  const target = fromFields(upload);
  const s3 = await getOrgS3(args.organizationId, upload.key, { target });

  const claimedAt = new Date();
  const claimId = randomUUID();
  const [claimed] = await db
    .update(Upload)
    .set({ claimedAt, claimId })
    .where(
      and(
        eq(Upload.id, upload.id),
        isNull(Upload.consumedAt),
        or(isNull(Upload.claimedAt), lt(Upload.claimedAt, leaseStart)),
        gt(Upload.expiresAt, new Date()),
      ),
    )
    .returning({ id: Upload.id });
  if (!claimed) throw uploadAlreadyUsed();

  let immutableKey: string | null = null;
  try {
    if (upload.multipartId) {
      await completeMultipart(s3, upload.key, upload.multipartId, upload.size);
    }
    const size = await storedSize(s3, args.organizationId, upload.key);
    if (size !== upload.size) {
      throw unprocessable(
        `Stored size ${size} does not match the declared ${upload.size} bytes.`,
      );
    }
    let finalKey = upload.key;
    if (!upload.multipartId) {
      immutableKey = `${upload.key}.immutable-${upload.id}.${claimId}`;
      await copyObjectIntoHvelvPrefix({
        orgS3: s3,
        sourceKey: upload.key,
        destKey: immutableKey,
        contentLength: size,
        contentType: upload.contentType,
        // Preserve creator binding across the REPLACE copy (finalize checks
        // the hvelv-created-by stamp against the acting user).
        ...(upload.createdById
          ? { metadata: { [TUS_CREATED_BY_METADATA_KEY]: upload.createdById } }
          : {}),
      });
      const immutableSize = await storedSize(
        s3,
        args.organizationId,
        immutableKey,
      );
      if (immutableSize !== size) {
        throw unprocessable(
          `Stored size ${immutableSize} does not match the declared ${size} bytes.`,
        );
      }
      finalKey = immutableKey;
    }
    const bytes = size > 0 ? await sniffHead(s3, finalKey) : null;
    const contentType = resolveUploadContentType({
      declaredType: upload.contentType,
      fileName: upload.fileName,
      bytes,
    });
    if (immutableKey) {
      const [moved] = await db
        .update(Upload)
        .set({ key: immutableKey })
        .where(
          and(
            eq(Upload.id, upload.id),
            eq(Upload.claimId, claimId),
            isNull(Upload.consumedAt),
          ),
        )
        .returning({ id: Upload.id });
      if (!moved) throw uploadAlreadyUsed();
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await s3.client.send(
            new DeleteObjectCommand({
              Bucket: s3.config.bucket,
              Key: upload.key,
            }),
          );
          break;
        } catch (error) {
          if (attempt === 2) {
            console.error(
              "Failed to remove single-part upload staging object",
              { key: upload.key, error },
            );
          } else {
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
        }
      }
    }
    return {
      id: upload.id,
      key: finalKey,
      size,
      fileName: upload.fileName,
      target,
      claimId,
      contentType,
    };
  } catch (error) {
    if (immutableKey) {
      await s3.client
        .send(
          new DeleteObjectCommand({
            Bucket: s3.config.bucket,
            Key: immutableKey,
          }),
        )
        .catch((cleanupError: unknown) => {
          console.error(
            "Failed to remove immutable upload copy after claim failure",
            { key: immutableKey, error: cleanupError },
          );
        });
    }
    // The claim is written just above; a failure after it must not burn the
    // upload, or a transient S3 read leaves the client with a permanent 409.
    await releaseClaim(upload.id, claimId).catch((releaseError: unknown) => {
      console.error("Failed to release upload claim after failure", {
        uploadId: upload.id,
        error: releaseError,
      });
    });
    throw error;
  }
}

/** Consume the current claim; a later claim token can never match it. */
export async function consumeClaim(
  tx: DbOrTx,
  claim: Pick<ClaimedUpload, "id" | "claimId">,
): Promise<void> {
  const [consumed] = await tx
    .update(Upload)
    .set({ consumedAt: new Date(), claimId: null })
    .where(
      and(
        eq(Upload.id, claim.id),
        eq(Upload.claimId, claim.claimId),
        isNull(Upload.consumedAt),
      ),
    )
    .returning({ id: Upload.id });
  if (!consumed) throw uploadAlreadyUsed();
}

/** Undo the current claim; the bytes stay for a retry. */
export async function releaseClaim(id: string, claimId: string): Promise<void> {
  await db
    .update(Upload)
    .set({ claimedAt: null, claimId: null })
    .where(
      and(
        eq(Upload.id, id),
        eq(Upload.claimId, claimId),
        isNull(Upload.consumedAt),
      ),
    );
}
