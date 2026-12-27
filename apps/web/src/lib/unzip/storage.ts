import "server-only";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";

import type { StorageTarget } from "@hvelv/object-storage";

import { getOrgS3 } from "@/lib/storage/s3Client";
import { buildOrgObjectKey, isValidS3Key } from "@/lib/storage/s3Key";
import type { JsonObject } from "@/lib/types/jsonValue";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import { safeSlugPart } from "@/lib/utils/text/slug";

import { errorMessage } from "./rejection";

/** Determinism makes retries idempotent: a retry overwrites the same keys. */
export function buildUnzipEntryKey(args: {
  organizationId: string;
  organizationMetadata: unknown;
  zipDocumentId: string;
  entryIndex: number;
  fileName: string;
  /** Stamped bucket the entry bytes land in (wins over metadata routing). */
  target?: StorageTarget | undefined;
}): string {
  const metadata = args.organizationMetadata as string | JsonObject | null;
  const safeEntryName = safeSlugPart(args.fileName, {
    maxLength: 180,
    fallback: "file",
  });
  return buildOrgObjectKey({
    organizationId: args.organizationId,
    organizationMetadata: metadata,
    tail: `uploads/unzip/${args.zipDocumentId}/${args.entryIndex}/${safeEntryName}`,
    target: args.target,
  }).key;
}

/** Best-effort org-scoped delete; never throws. */
export async function deleteOrgObject(opts: {
  organizationId: string;
  key: string;
  organizationMetadata?: unknown;
  label?: string | undefined;
  /** Stamped bucket the object lives in; wins over metadata routing. */
  target?: StorageTarget | undefined;
}): Promise<void> {
  const { organizationId, key, organizationMetadata, label } = opts;
  if (!isValidS3Key(key) || !keyOrgMatches(organizationId, key)) {
    console.warn(
      `[unzip-cleanup] Refusing to delete ${label ?? "object"} (key check failed)`,
      { key },
    );
    return;
  }
  try {
    const { client, config } = await getOrgS3(organizationId, key, {
      ...(organizationMetadata != null
        ? {
            orgMetadata: organizationMetadata as string | JsonObject | null,
          }
        : {}),
      ...(opts.target ? { target: opts.target } : {}),
    });
    await client.send(
      new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
    );
  } catch (error) {
    console.warn(`[unzip-cleanup] Failed to delete ${label ?? "object"}`, {
      key,
      message: errorMessage(error),
    });
  }
}
