import "server-only";

import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";

import type { DocumentStorageType } from "@hvelv/db";
import type { StorageTarget } from "@hvelv/object-storage";

import { getOrgS3, type OrgS3 } from "./s3Client";
import { assertOrgObjectKey } from "./s3Key";

export interface FileDeletion {
  type: DocumentStorageType;
  data: string;
  organizationId: string;
  /** Original target when the caller has it. */
  target?: StorageTarget | undefined;
  /** Pre-resolved client for batch cleanup. */
  orgS3?: OrgS3 | undefined;
  /** Root-level pre-fix export key; the caller must hold the org-scoped row. */
  allowLegacyExportKey?: boolean | undefined;
}

export async function deleteFile({
  type,
  data,
  organizationId,
  target,
  orgS3,
  allowLegacyExportKey,
}: FileDeletion): Promise<void> {
  if (!data) return;

  if (type === "S3_PATH") {
    assertOrgObjectKey(organizationId, data, { allowLegacyExportKey });
    await deleteFileFromS3(data, organizationId, target, orgS3);
    return;
  }
}

async function deleteFileFromS3(
  filePath: string,
  organizationId: string,
  target?: StorageTarget,
  orgS3?: OrgS3,
): Promise<void> {
  const { client, config } =
    orgS3 ??
    (await getOrgS3(organizationId, filePath, target ? { target } : {}));

  const normalizedPath = filePath.trim();
  if (!normalizedPath) {
    throw new Error("Cannot delete S3 object with empty key");
  }
  if (normalizedPath.endsWith("/")) {
    throw new Error(
      `Refusing unsafe prefix delete for key "${normalizedPath}". Only exact object key deletes are allowed.`,
    );
  }

  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucket,
        Key: normalizedPath,
      }),
    );
  } catch (error) {
    console.error("Error deleting file from S3:", error);
    throw error;
  }
}

/** Listing pages one org-prefix purge may walk; a hostile endpoint cannot
 *  keep the walk alive forever. */
const MAX_PURGE_PAGES = 1000;

/** Delete every object under `prefix` in the target bucket (bounded pages).
 *  Used when an org goes away: rows only cover objects they still point at. */
export async function purgeStoragePrefix(args: {
  organizationId: string;
  target: StorageTarget;
  prefix: string;
}): Promise<{ deleted: number; failed: number }> {
  const { client, config } = await getOrgS3(args.organizationId, undefined, {
    target: args.target,
  });
  let deleted = 0;
  let failed = 0;
  let token: string | undefined;
  for (let page = 0; page < MAX_PURGE_PAGES; page += 1) {
    const listed = await client.send(
      new ListObjectsV2Command({
        Bucket: config.bucket,
        Prefix: args.prefix,
        ContinuationToken: token,
      }),
    );
    const objects = (listed.Contents ?? []).flatMap((object) =>
      object.Key ? [{ Key: object.Key }] : [],
    );
    for (let i = 0; i < objects.length; i += 1000) {
      const result = await client.send(
        new DeleteObjectsCommand({
          Bucket: config.bucket,
          Delete: { Objects: objects.slice(i, i + 1000) },
        }),
      );
      deleted += result.Deleted?.length ?? 0;
      failed += result.Errors?.length ?? 0;
    }
    const next = listed.NextContinuationToken;
    if (!listed.IsTruncated) break;
    if (!next || next === token) break;
    token = next;
  }
  return { deleted, failed };
}
