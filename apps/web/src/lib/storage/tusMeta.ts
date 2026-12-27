import "server-only";

import {
  CopyObjectCommand,
  HeadObjectCommand,
  type CopyObjectCommandInput,
  type HeadObjectCommandOutput,
} from "@aws-sdk/client-s3";

import type { StorageTarget } from "@hvelv/object-storage";

import { multipartCopyObject } from "@/lib/storage/import/copyObject";
import { COPY_OBJECT_MAX_BYTES } from "@/lib/storage/import/limits";
import { encodeCopySource } from "@/lib/storage/import/prefixes";
import { getOrgS3, withSse } from "@/lib/storage/s3Client";

export type TusBucketOverride = {
  bucket?: string | undefined;
};

/** S3 user-metadata key recording the dashboard user who finished a TUS upload. */
export const TUS_CREATED_BY_METADATA_KEY = "hvelv-created-by";

type S3ErrorLike = {
  name?: string | undefined;
  $metadata?: { httpStatusCode?: number | undefined } | undefined;
} & Error;

function isS3ObjectNotFoundError(error: unknown): boolean {
  const s3Error = error as S3ErrorLike;
  return (
    s3Error.name === "NotFound" || s3Error.$metadata?.httpStatusCode === 404
  );
}

export async function updateTusS3Metadata(
  organizationId: string,
  objectKey: string,
  uploadBucket: string,
  contentType: string,
  contentDisposition: string,
  target: StorageTarget,
  metadata?: Record<string, string> | undefined,
): Promise<void> {
  const orgS3 = await getOrgS3(organizationId, objectKey, { target });
  const { client, config } = orgS3;

  if (config.bucket !== uploadBucket) {
    throw new Error(
      `TUS upload target changed: upload is in ${uploadBucket}, resolved ${config.bucket}`,
    );
  }

  let head: HeadObjectCommandOutput;
  try {
    head = await client.send(
      new HeadObjectCommand({
        Bucket: uploadBucket,
        Key: objectKey,
      }),
    );
  } catch (headError: unknown) {
    if (isS3ObjectNotFoundError(headError)) {
      console.warn(
        `File not found when updating metadata after TUS upload: ${objectKey}`,
      );
      return;
    }
    throw headError;
  }

  {
    // CopyObject cannot address objects over 5GB; fall back to a multipart copy
    // that carries the new metadata via CreateMultipartUpload.
    const contentLength = head.ContentLength ?? 0;
    if (contentLength > COPY_OBJECT_MAX_BYTES) {
      await multipartCopyObject({
        orgS3,
        copySource: encodeCopySource(uploadBucket, objectKey),
        destKey: objectKey,
        contentLength,
        contentType,
        contentDisposition,
        metadata,
      });
      return;
    }

    const copyInput: CopyObjectCommandInput = {
      Bucket: uploadBucket,
      CopySource: encodeCopySource(uploadBucket, objectKey),
      Key: objectKey,
      ContentType: contentType,
      ContentDisposition: contentDisposition,
      MetadataDirective: "REPLACE",
      ...(metadata ? { Metadata: metadata } : {}),
    };

    await client.send(new CopyObjectCommand(withSse(copyInput, config)));
  }
}
