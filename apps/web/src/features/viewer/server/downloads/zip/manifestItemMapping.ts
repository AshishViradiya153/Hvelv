import type { StorageTarget } from "@hvelv/object-storage";

import type { BulkZipFile } from "@/lib/storage/bulkZip";
import { normalizeZipPath } from "@/lib/storage/zipPath";

import type { DownloadManifest } from "./manifest";

type ManifestItem = DownloadManifest["items"][number];

/** The version columns the mapping reads; the caller loads them from the DB. */
export type ManifestVersionRow = {
  documentId: string;
  type: string | null;
  originalFilePath: string | null;
  transcodedFilePath: string | null;
  contentType: string | null;
  pageCount: number | null;
  storageType: string;
};

function zipItemType(type: string | null): BulkZipFile["type"] {
  if (
    type === "pdf" ||
    type === "image" ||
    type === "video" ||
    type === "audio"
  )
    return type;
  return "other";
}

/** Pure half of the manifest rebuild: a stale/mismatched version yields no item. */
export function manifestItemToZipFile(
  item: ManifestItem,
  version: ManifestVersionRow | undefined,
  target?: StorageTarget | undefined,
): BulkZipFile | null {
  if (
    !version ||
    version.documentId !== item.documentId ||
    version.storageType !== "S3_PATH"
  ) {
    return null;
  }
  const key = version.transcodedFilePath || version.originalFilePath;
  if (!key) return null;
  return {
    key,
    // Same canonical rule as the writer: a manifest entry must name the
    // exact ZIP member it was written as.
    zipPath: normalizeZipPath(item.relativePath),
    type: zipItemType(version.type),
    originalFileName: item.relativePath.split("/").pop() ?? "file",
    pageCount: version.pageCount ?? null,
    contentType: version.contentType ?? null,
    target,
  };
}
