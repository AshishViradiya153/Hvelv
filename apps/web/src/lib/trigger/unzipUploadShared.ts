import "server-only";

import fs from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

import { discardResponseBody, fetchStorageUrl } from "@/lib/storage/safeFetch";
import { getSignedDownloadUrl } from "@/lib/storage/signedUrl";
import type { JsonObject } from "@/lib/types/jsonValue";
import * as zip from "@/lib/unzip/zip";

const S3_FETCH_TTFB_TIMEOUT_MS = 60 * 1000;

export function mapFolderEntry(
  entry:
    | {
        libraryFolderId: string | null;
        roomFolderId: string | null;
        roomFolderName: string | null;
      }
    | undefined,
): {
  folderId: string | null;
  roomFolderId: string | null;
  roomFolderName?: string | null | undefined;
} | null {
  if (!entry) return null;
  return {
    folderId: entry.libraryFolderId,
    roomFolderId: entry.roomFolderId,
    roomFolderName: entry.roomFolderName,
  };
}
/** Stream the zip object to a temp file (yauzl needs random access). */
export async function downloadZipToTemp(opts: {
  zipKey: string;
  organizationId: string;
  organizationMetadata: string | JsonObject | null;
  tmpPath: string;
  /** Zip version's stamped target; rotation must not repoint the read. */
  target?: import("@hvelv/object-storage").StorageTarget | undefined;
}): Promise<void> {
  const { zipKey, organizationId, organizationMetadata, tmpPath, target } =
    opts;
  const url = await getSignedDownloadUrl(zipKey, organizationId, 15 * 60, {
    orgMetadata: organizationMetadata ?? undefined,
    ...(target ? { target } : {}),
  });
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const armIdleTimeout = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), S3_FETCH_TTFB_TIMEOUT_MS);
  };
  armIdleTimeout();
  try {
    const response = await fetchStorageUrl(url, {
      signal: controller.signal,
    });
    if (!response.ok || !response.body) {
      discardResponseBody(response);
      throw new Error(
        `Failed to read archive from storage (${response.status})`,
      );
    }
    const body = response.body;
    await pipeline(
      Readable.fromWeb(body as import("stream/web").ReadableStream<Uint8Array>),
      zip.zipUploadLimitTransform(),
      new Transform({
        transform(chunk, _encoding, callback) {
          armIdleTimeout();
          callback(null, chunk);
        },
      }),
      fs.createWriteStream(tmpPath, { flags: "w", mode: 0o600 }),
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}
