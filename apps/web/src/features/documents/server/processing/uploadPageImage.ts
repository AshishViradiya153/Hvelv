import "server-only";

import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { DeleteObjectCommand, PutObjectCommand, S3 } from "@aws-sdk/client-s3";

import { db } from "@hvelv/db";
import type { StorageTarget } from "@hvelv/object-storage";

import type { PdfSearchIndex } from "@/features/documents/server/processing/pdfSearchModel";
import type { PageImage } from "@/features/documents/server/processing/pdfToImages";
import { pdfSearchIndexObjectKey } from "@/lib/storage/pdfSearchIndexKey";
import { getOrgS3, withSse } from "@/lib/storage/s3Client";
import type { S3StorageSettings } from "@/lib/storage/s3Config";
import { targetForVersionRow } from "@/lib/storage/versionKey";
import { derivedKeyPrefix } from "@/lib/utils/derivedKeyPrefix";

const gzipAsync = promisify(gzip);

export type PageImageFormat = "png" | "jpeg" | "webp";

export interface PageUploadContext {
  client: S3;
  config: S3StorageSettings;
  keyDir: string;
  contentType: string;
  fileExtension: string;
  format: PageImageFormat;
  documentVersionId: string;
  documentId: string;
  organizationId: string;
  /** Stamped source target: derived-asset deletes must hit this bucket. */
  target: StorageTarget;
}

const UPLOAD_RETRY_ATTEMPTS = 3;
const UPLOAD_RETRY_DELAY_MS = 1000;

const CONTENT_TYPE_MAP: Record<PageImageFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

/** Fetch the S3 client + key prefix once up front so per-page uploads stay cheap. */
export async function getPageUploadContext(
  documentVersionId: string,
  format: PageImageFormat = "webp",
): Promise<PageUploadContext> {
  const documentVersion = await db.query.DocumentVersion.findFirst({
    columns: {
      documentId: true,
      originalFilePath: true,
      bucket: true,
      region: true,
      provider: true,
      endpoint: true,
      credentialId: true,
      keyPrefix: true,
      forcePathStyle: true,
    },
    where: { id: documentVersionId },
    with: {
      document: {
        columns: {
          id: true,
          organizationId: true,
        },
      },
    },
  });

  if (!documentVersion) {
    throw new Error(`Document version ${documentVersionId} not found`);
  }

  const documentId = documentVersion.documentId;
  const organizationId = documentVersion.document.organizationId;

  // Derived assets (pages, converted PDF, search index) live beside the
  // source version: route by its creation-time stamp, not current config.
  const stampedTarget = targetForVersionRow(documentVersion);
  const { client, config, target } = await getOrgS3(
    organizationId,
    documentVersion.originalFilePath || undefined,
    { maxAttempts: 3, ...(stampedTarget ? { target: stampedTarget } : {}) },
  );

  const keyDir = derivedKeyPrefix({
    originalFilePath: documentVersion.originalFilePath,
    organizationId,
    documentId,
    target,
  });

  return {
    client,
    config,
    target,
    keyDir,
    contentType: CONTENT_TYPE_MAP[format],
    fileExtension: format === "jpeg" ? "jpg" : format,
    format,
    documentVersionId,
    documentId,
    organizationId,
  };
}

async function uploadSinglePageImage(
  client: S3,
  bucket: string,
  s3Key: string,
  imageBuffer: Buffer,
  metadata: Record<string, string>,
  contentType: string,
  config: S3StorageSettings,
  retryAttempt = 0,
): Promise<void> {
  try {
    const command = new PutObjectCommand(
      withSse(
        {
          Bucket: bucket,
          Key: s3Key,
          Body: imageBuffer,
          ContentType: contentType,
          CacheControl: "private, max-age=31536000, immutable",
          Metadata: metadata,
        },
        config,
      ),
    );

    await client.send(command);
  } catch (error) {
    if (retryAttempt < UPLOAD_RETRY_ATTEMPTS) {
      const isRetryableError =
        error instanceof Error &&
        (error.message.includes("ECONNRESET") ||
          error.message.includes("ETIMEDOUT") ||
          error.message.includes("503") ||
          error.message.includes("500"));

      if (isRetryableError) {
        await new Promise((resolve) =>
          setTimeout(resolve, UPLOAD_RETRY_DELAY_MS * (retryAttempt + 1)),
        );
        return uploadSinglePageImage(
          client,
          bucket,
          s3Key,
          imageBuffer,
          metadata,
          contentType,
          config,
          retryAttempt + 1,
        );
      }
    }
    throw error;
  }
}

export async function uploadPageImage(
  ctx: PageUploadContext,
  page: PageImage,
): Promise<{ pageNumber: number; imagePath: string }> {
  const s3Key = `${ctx.keyDir}/pages/${page.pageNumber}.${ctx.fileExtension}`;

  const metadata = {
    documentVersionId: ctx.documentVersionId,
    documentId: ctx.documentId,
    organizationId: ctx.organizationId,
    pageNumber: page.pageNumber.toString(),
    uploadedAt: new Date().toISOString(),
    width: page.width.toString(),
    height: page.height.toString(),
    format: ctx.format,
  };

  await uploadSinglePageImage(
    ctx.client,
    ctx.config.bucket,
    s3Key,
    page.imageBuffer,
    metadata,
    ctx.contentType,
    ctx.config,
  );

  return { pageNumber: page.pageNumber, imagePath: s3Key };
}

/** Persist the converted search PDF; version-scoped keys make retries overwrite safely. */
export async function uploadConvertedPdf(
  ctx: PageUploadContext,
  pdfBuffer: Buffer,
): Promise<string> {
  const s3Key = `${ctx.keyDir}/converted-${ctx.documentVersionId}.pdf`;

  await uploadSinglePageImage(
    ctx.client,
    ctx.config.bucket,
    s3Key,
    pdfBuffer,
    {
      documentVersionId: ctx.documentVersionId,
      documentId: ctx.documentId,
      organizationId: ctx.organizationId,
      uploadedAt: new Date().toISOString(),
      format: "converted-pdf",
    },
    "application/pdf",
    ctx.config,
  );

  return s3Key;
}

export async function deletePdfSearchIndex(
  ctx: PageUploadContext,
): Promise<void> {
  await ctx.client.send(
    new DeleteObjectCommand({
      Bucket: ctx.config.bucket,
      Key: pdfSearchIndexObjectKey(ctx.keyDir),
    }),
  );
}

/** Persist the gzipped search index at a deterministic derived key. */
export async function uploadPdfSearchIndex(
  ctx: PageUploadContext,
  index: PdfSearchIndex,
): Promise<string> {
  const s3Key = pdfSearchIndexObjectKey(ctx.keyDir);

  // Store gzipped; readers decompress explicitly (no Content-Encoding set).
  const body = await gzipAsync(Buffer.from(JSON.stringify(index), "utf-8"));

  await uploadSinglePageImage(
    ctx.client,
    ctx.config.bucket,
    s3Key,
    body,
    {
      documentVersionId: ctx.documentVersionId,
      documentId: ctx.documentId,
      organizationId: ctx.organizationId,
      uploadedAt: new Date().toISOString(),
      format: "pdf-search-index",
    },
    "application/gzip",
    ctx.config,
  );

  return s3Key;
}
