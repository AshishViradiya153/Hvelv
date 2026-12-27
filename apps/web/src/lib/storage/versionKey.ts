import "server-only";

import type { DocumentStorageType } from "@hvelv/db";
import type { StorageTarget } from "@hvelv/object-storage";

import { ApiError } from "@/lib/api/errors";
import { isExternalDocumentType } from "@/lib/constants/fileTypes";

import { assertOrgObjectKey } from "./s3Key";
import { fromFields } from "./storageTarget";

export type VersionRow = {
  type: string | null;
  originalFilePath: string | null;
  transcodedFilePath: string | null;
  storageType: DocumentStorageType;
  /** Creation-time storage target stamp; absent on unstamped rows. */
  bucket?: string | null | undefined;
  region?: string | null | undefined;
  provider?: string | null | undefined;
  endpoint?: string | null | undefined;
  credentialId?: string | null | undefined;
  keyPrefix?: string | null | undefined;
  forcePathStyle?: boolean | null | undefined;
};

/** The version's stamped target, when present: deliveries route by it, never by current org config. */
export function targetForVersionRow(
  row: Pick<
    VersionRow,
    | "bucket"
    | "region"
    | "provider"
    | "endpoint"
    | "credentialId"
    | "keyPrefix"
    | "forcePathStyle"
  >,
): StorageTarget | undefined {
  if (!row.bucket || !row.region || !row.provider) return undefined;
  try {
    return fromFields({
      bucket: row.bucket,
      region: row.region,
      provider: row.provider,
      endpoint: row.endpoint ?? null,
      credentialId: row.credentialId ?? null,
      keyPrefix: row.keyPrefix ?? null,
      forcePathStyle: row.forcePathStyle ?? null,
    });
  } catch {
    return undefined;
  }
}

export function versionS3Key(row: VersionRow, organizationId: string): string {
  if (isExternalDocumentType(row.type)) {
    throw new ApiError({
      code: "forbidden",
      message: `${row.type === "notion" ? "Notion" : "Link"} documents cannot be downloaded`,
    });
  }

  const key =
    row.type === "video" || row.type === "audio"
      ? row.transcodedFilePath || row.originalFilePath
      : row.originalFilePath;

  if (!key) {
    throw new ApiError({
      code: "not_found",
      message: "File not found",
    });
  }

  if (key.includes("://")) {
    throw new ApiError({
      code: "forbidden",
      message: "File does not belong to this workspace",
    });
  }

  if (row.storageType !== "S3_PATH") {
    throw new ApiError({
      code: "bad_request",
      message: "File storage type not supported for download",
    });
  }

  // Shape alone proves nothing about ownership; every other read path gates on
  // the org too.
  try {
    assertOrgObjectKey(organizationId, key);
  } catch {
    throw new ApiError({
      code: "forbidden",
      message: "File does not belong to this workspace",
    });
  }

  return key;
}
