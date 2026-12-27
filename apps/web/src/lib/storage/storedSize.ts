import "server-only";

import { HeadObjectCommand } from "@aws-sdk/client-s3";

import type { DocumentStorageType } from "@hvelv/db";
import type { StorageTarget } from "@hvelv/object-storage";

import { ApiError } from "@/lib/api/errors";
import { getOrgS3, type OrgS3 } from "@/lib/storage/s3Client";
import { toApiErrorFromS3 } from "@/lib/storage/s3Errors";
import { TUS_CREATED_BY_METADATA_KEY } from "@/lib/storage/tusMeta";
import type { JsonObject } from "@/lib/types/jsonValue";

/** S3 `ContentLength` is ground truth; a missing object throws so a row never points at nothing. */
export async function resolveStoredSize(args: {
  organizationId: string;
  storageType: DocumentStorageType;
  key?: string | null | undefined;
  claimedSize?: number | null | undefined;
  /** Pre-resolved client; per key would stampede the pg pool and redo endpoint validation. */
  s3?: OrgS3 | undefined;
  orgMetadata?: string | JsonObject | null | undefined;
  target?: StorageTarget | undefined;
  expectedCreatedBy?: string | null | undefined;
}): Promise<number> {
  const { organizationId, storageType, key, claimedSize } = args;
  if (storageType === "EXTERNAL" || !key) return claimedSize ?? 0;

  const { client, config } =
    args.s3 ??
    (await getOrgS3(organizationId, key, {
      ...(args.orgMetadata === undefined
        ? {}
        : { orgMetadata: args.orgMetadata }),
      ...(args.target ? { target: args.target } : {}),
    }));
  try {
    const head = await client.send(
      new HeadObjectCommand({ Bucket: config.bucket, Key: key }),
    );
    const stamp = head.Metadata?.[TUS_CREATED_BY_METADATA_KEY];
    if (args.expectedCreatedBy && stamp && stamp !== args.expectedCreatedBy) {
      throw new ApiError({
        code: "bad_request",
        message: "Upload not found for this organization",
      });
    }
    return typeof head.ContentLength === "number"
      ? head.ContentLength
      : (claimedSize ?? 0);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const mapped = toApiErrorFromS3(error);
    if (mapped.code === "not_found") {
      throw new ApiError({
        code: "bad_request",
        message: "Upload not found for this organization",
      });
    }
    throw mapped;
  }
}
