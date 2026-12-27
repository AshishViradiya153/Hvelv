import "server-only";

import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  UploadPartCopyCommand,
  type S3,
} from "@aws-sdk/client-s3";

import { withSse, type OrgS3 } from "@/lib/storage/s3Client";

import {
  COPY_OBJECT_MAX_BYTES,
  COPY_PART_CONCURRENCY,
  COPY_PART_SIZE_BYTES,
} from "./limits";
import { mapPool } from "./pool";
import { encodeCopySource } from "./prefixes";

export async function headSourceObject(args: {
  client: S3;
  bucket: string;
  key: string;
}): Promise<{
  contentType: string | null;
  contentLength: number;
  etag: string | null;
}> {
  const head = await args.client.send(
    new HeadObjectCommand({
      Bucket: args.bucket,
      Key: args.key,
    }),
  );
  return {
    contentType: head.ContentType ?? null,
    contentLength: head.ContentLength ?? 0,
    etag: head.ETag ?? null,
  };
}

export async function copyObjectIntoHvelvPrefix(args: {
  orgS3: OrgS3;
  sourceKey: string;
  destKey: string;
  contentLength: number;
  contentType: string | null;
  /** User metadata stamped on the copy (REPLACE path); absent keeps COPY. */
  metadata?: Record<string, string> | undefined;
}): Promise<void> {
  const { client, config } = args.orgS3;
  const bucket = config.bucket;
  const copySource = encodeCopySource(bucket, args.sourceKey);

  if (args.contentLength <= COPY_OBJECT_MAX_BYTES) {
    await client.send(
      new CopyObjectCommand(
        withSse(
          {
            Bucket: bucket,
            CopySource: copySource,
            Key: args.destKey,
            // Hvelv's MIME is authoritative; REPLACE intentionally drops the
            // customer object's own metadata, which the product does not use.
            MetadataDirective:
              args.contentType || args.metadata ? "REPLACE" : "COPY",
            ...(args.contentType ? { ContentType: args.contentType } : {}),
            ...(args.metadata ? { Metadata: args.metadata } : {}),
          },
          config,
        ),
      ),
    );
  } else {
    await multipartCopyObject({
      orgS3: args.orgS3,
      copySource,
      destKey: args.destKey,
      contentLength: args.contentLength,
      contentType: args.contentType,
      metadata: args.metadata,
    });
  }

  // The source may have been overwritten between planning and copy; a size
  // mismatch means the copy does not hold the planned bytes. Fail loudly
  // (caller cleans up the dest) instead of recording a phantom version.
  const dest = await headSourceObject({
    client,
    bucket,
    key: args.destKey,
  });
  if (dest.contentLength !== args.contentLength) {
    throw new Error(
      `Copied size ${dest.contentLength} does not match source size ${args.contentLength} for ${args.destKey}`,
    );
  }
}

/** Multipart copy above CopyObject's 5 GB ceiling; dest metadata comes from CreateMultipartUpload. */
export async function multipartCopyObject(args: {
  orgS3: OrgS3;
  copySource: string;
  destKey: string;
  contentLength: number;
  contentType?: string | null | undefined;
  contentDisposition?: string | null | undefined;
  metadata?: Record<string, string> | undefined;
}): Promise<void> {
  const { client, config } = args.orgS3;
  const bucket = config.bucket;

  const created = await client.send(
    new CreateMultipartUploadCommand(
      withSse(
        {
          Bucket: bucket,
          Key: args.destKey,
          ...(args.contentType ? { ContentType: args.contentType } : {}),
          ...(args.contentDisposition
            ? { ContentDisposition: args.contentDisposition }
            : {}),
          ...(args.metadata ? { Metadata: args.metadata } : {}),
        },
        config,
      ),
    ),
  );
  const uploadId = created.UploadId;
  if (!uploadId) {
    throw new Error("Failed to start multipart copy");
  }

  try {
    // Complete requires ascending part numbers; mapPool preserves input order.
    const totalParts = Math.ceil(args.contentLength / COPY_PART_SIZE_BYTES);
    const parts = await mapPool(
      Array.from({ length: totalParts }, (_, i) => i + 1),
      COPY_PART_CONCURRENCY,
      async (partNumber): Promise<{ ETag: string; PartNumber: number }> => {
        const start = (partNumber - 1) * COPY_PART_SIZE_BYTES;
        const end =
          Math.min(start + COPY_PART_SIZE_BYTES, args.contentLength) - 1;
        const copied = await client.send(
          new UploadPartCopyCommand({
            Bucket: bucket,
            Key: args.destKey,
            UploadId: uploadId,
            PartNumber: partNumber,
            CopySource: args.copySource,
            CopySourceRange: `bytes=${start}-${end}`,
          }),
        );
        const etag = copied.CopyPartResult?.ETag;
        if (!etag) {
          throw new Error("Multipart copy part missing ETag");
        }
        return { ETag: etag, PartNumber: partNumber };
      },
    );

    await client.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucket,
        Key: args.destKey,
        UploadId: uploadId,
        MultipartUpload: { Parts: parts },
      }),
    );
  } catch (error) {
    await client
      .send(
        new AbortMultipartUploadCommand({
          Bucket: bucket,
          Key: args.destKey,
          UploadId: uploadId,
        }),
      )
      .catch(() => undefined);
    throw error;
  }
}
