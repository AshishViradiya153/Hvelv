import "server-only";

import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { LRUCache } from "lru-cache";

import type { StorageTarget } from "@hvelv/object-storage";

import {
  PDF_MAX_LINES,
  PDF_SEARCH_INDEX_MAX_PAGES,
  PDF_SEARCH_INDEX_VERSION,
  PDF_SEARCH_MAX_LINE_LENGTH,
  type PdfSearchIndex,
  type PdfSearchLine,
  type PdfSearchWord,
} from "@/features/documents/server/processing/pdfSearchModel";
import { readS3BodyBytes } from "@/lib/storage/download";
import { pdfSearchIndexObjectKey } from "@/lib/storage/pdfSearchIndexKey";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { targetFingerprint } from "@/lib/storage/storageTarget";
import { singleflight } from "@/lib/utils/async/singleflight";
import { derivedKeyPrefix } from "@/lib/utils/derivedKeyPrefix";

const gunzipAsync = promisify(gunzip);

/** Rough in-memory size (UTF-16 strings + object overhead). */
function estimateIndexBytes(index: PdfSearchIndex): number {
  let bytes = 0;
  for (const page of index.pages) {
    bytes += 96;
    for (const line of page.lines) {
      bytes += 96 + line[0].length * 2;
      for (const word of line[5] ?? []) {
        bytes += 144 + word[0].length * 2 + (word[5]?.length ?? 0) * 8;
      }
    }
  }
  return Math.max(1, bytes);
}
const PDF_INDEX_MAX_ZIP_BYTES = 32 * 1024 * 1024;

const PDF_INDEX_MAX_RAW_BYTES = 64 * 1024 * 1024;

const INDEX_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Immutable per version; budget must admit valid large indexes (64 MiB
 * raw cap) or the LRU silently refuses them and every search re-fetches. */
const indexCache = new LRUCache<string, PdfSearchIndex>({
  max: 100,
  maxSize: 128 * 1024 * 1024,
  maxEntrySize: 128 * 1024 * 1024,
  sizeCalculation: estimateIndexBytes,
  ttl: INDEX_CACHE_TTL_MS,
});

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as {
    name?: string | undefined;
    Code?: string | undefined;
    $metadata?: { httpStatusCode?: number | undefined } | undefined;
  };
  return (
    candidate.name === "NoSuchKey" ||
    candidate.name === "NotFound" ||
    candidate.Code === "NoSuchKey" ||
    candidate.$metadata?.httpStatusCode === 404
  );
}

function isFiniteBox(value: unknown, offset = 0): boolean {
  if (!Array.isArray(value) || value.length < offset + 4) return false;
  for (let index = offset; index < offset + 4; index++) {
    const coordinate: unknown = value[index];
    if (typeof coordinate !== "number" || !Number.isFinite(coordinate)) {
      return false;
    }
  }
  return true;
}

function isPdfSearchWord(value: unknown): value is PdfSearchWord {
  if (!Array.isArray(value) || (value.length !== 5 && value.length !== 6)) {
    return false;
  }
  if (
    typeof value[0] !== "string" ||
    value[0].length > PDF_SEARCH_MAX_LINE_LENGTH ||
    !isFiniteBox(value, 1)
  ) {
    return false;
  }
  if (value[5] === undefined) return true;
  return (
    Array.isArray(value[5]) &&
    value[5].length === value[0].length * 4 &&
    value[5].length <= PDF_SEARCH_MAX_LINE_LENGTH * 4
  );
}

function isPdfSearchLine(value: unknown): value is PdfSearchLine {
  if (!Array.isArray(value) || (value.length !== 5 && value.length !== 6)) {
    return false;
  }
  if (
    typeof value[0] !== "string" ||
    value[0].length > PDF_SEARCH_MAX_LINE_LENGTH ||
    !isFiniteBox(value, 1)
  ) {
    return false;
  }
  return (
    value[5] === undefined ||
    (Array.isArray(value[5]) &&
      value[5].length <= PDF_SEARCH_MAX_LINE_LENGTH &&
      value[5].every(isPdfSearchWord))
  );
}

function isPdfSearchIndex(
  value: unknown,
  maxPages: number,
): value is PdfSearchIndex {
  if (!value || typeof value !== "object") return false;
  const index = value as Record<string, unknown>;
  if (
    index["version"] !== PDF_SEARCH_INDEX_VERSION ||
    typeof index["pageCount"] !== "number" ||
    !Number.isInteger(index["pageCount"]) ||
    index["pageCount"] < 1 ||
    index["pageCount"] > maxPages ||
    !Array.isArray(index["pages"]) ||
    index["pages"]["length"] !== index["pageCount"]
  ) {
    return false;
  }

  return index["pages"]["every"]((page: unknown, pageIndex: number) => {
    if (!page || typeof page !== "object") return false;
    const candidate = page as Record<string, unknown>;
    return (
      candidate["pageNumber"] === pageIndex + 1 &&
      typeof candidate["width"] === "number" &&
      Number.isFinite(candidate["width"]) &&
      candidate["width"] > 0 &&
      typeof candidate["height"] === "number" &&
      Number.isFinite(candidate["height"]) &&
      candidate["height"] > 0 &&
      Array.isArray(candidate["lines"]) &&
      candidate["lines"]["length"] <= PDF_MAX_LINES &&
      candidate["lines"]["every"](isPdfSearchLine)
    );
  });
}

export function invalidatePdfSearchIndex(input: {
  organizationId: string;
  documentId: string;
}): void {
  const prefix = `${input.organizationId}:${input.documentId}:`;
  for (const key of indexCache.keys()) {
    if (key.startsWith(prefix)) indexCache.delete(key);
  }
}

export interface LoadPdfSearchIndexArgs {
  organizationId: string;
  documentId: string;
  originalFilePath: string | null | undefined;
  /** Version's stamped target; the index lives beside its source version. */
  target?: StorageTarget | undefined;
  limits?: {
    maxCompressedBytes?: number | undefined;
    maxUncompressedBytes?: number | undefined;
    maxPages?: number | undefined;
  };
}

/** Load a version's index; `null` when it doesn't exist. */
export async function loadPdfSearchIndex(
  args: LoadPdfSearchIndexArgs,
): Promise<PdfSearchIndex | null> {
  const {
    organizationId,
    documentId,
    originalFilePath,
    target: stampedTarget,
  } = args;
  const maxCompressedBytes =
    args.limits?.maxCompressedBytes ?? PDF_INDEX_MAX_ZIP_BYTES;
  const maxUncompressedBytes =
    args.limits?.maxUncompressedBytes ?? PDF_INDEX_MAX_RAW_BYTES;
  const maxPages = args.limits?.maxPages ?? PDF_SEARCH_INDEX_MAX_PAGES;

  // Cache before getOrgS3 (which reads org metadata from the DB).
  const cacheKey = `${organizationId}:${documentId}:${originalFilePath ?? ""}:${stampedTarget ? targetFingerprint(stampedTarget) : ""}:${maxCompressedBytes}:${maxUncompressedBytes}:${maxPages}`;
  const cached = indexCache.get(cacheKey);
  if (cached) return cached;

  return singleflight(`pdf-search-index:${cacheKey}`, async () => {
    // A flight that finished between the check above and this call cached it.
    const raced = indexCache.get(cacheKey);
    if (raced) return raced;

    const { client, config, target } = await getOrgS3(
      organizationId,
      originalFilePath || undefined,
      stampedTarget ? { target: stampedTarget } : {},
    );
    const keyDir = derivedKeyPrefix({
      originalFilePath,
      organizationId,
      documentId,
      target,
    });
    const objectKey = pdfSearchIndexObjectKey(keyDir);

    let body: string | undefined;
    try {
      const response = await client.send(
        new GetObjectCommand({ Bucket: config.bucket, Key: objectKey }),
      );
      if (response.Body) {
        try {
          const bytes = await readS3BodyBytes(
            response.Body,
            maxCompressedBytes,
          );
          body = (
            await gunzipAsync(bytes, {
              maxOutputLength: maxUncompressedBytes,
            })
          ).toString("utf-8");
        } catch {
          // Corrupt object: treat as missing.
          return null;
        }
      }
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }

    if (!body) return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return null;
    }

    if (!isPdfSearchIndex(parsed, maxPages)) return null;

    indexCache.set(cacheKey, parsed);
    return parsed;
  });
}
