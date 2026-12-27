import "server-only";

import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { ApiError } from "@/lib/api/errors";

import { buildAttachmentDisposition } from "./contentDisposition";
import { assertOrgSignedUrlAccess, getOrgS3, type S3Options } from "./s3Client";
import { assertOrgObjectKey } from "./s3Key";

type SignOptions = Pick<S3Options, "orgMetadata" | "maxAttempts" | "target">;

export type SignedDownloadUrlOptions = SignOptions & {
  asAttachment?:
    | {
        filename: string;
        contentType?: string | undefined;
      }
    | undefined;
  /** Root-level pre-fix export key; the caller must hold the org-scoped row. */
  allowLegacyExportKey?: boolean | undefined;
};

export const BROWSER_PRESIGN_TTL_SEC = 5 * 60;

export const MAX_PRESIGN_TTL_SEC = 15 * 60;

/** Central ceiling: a caller cannot mint a longer-lived bearer URL. */
function clampPresignTtl(expiresIn: number): number {
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    return BROWSER_PRESIGN_TTL_SEC;
  }
  return Math.min(Math.floor(expiresIn), MAX_PRESIGN_TTL_SEC);
}

export async function getSignedDownloadUrl(
  key: string,
  organizationId: string,
  expiresIn: number = BROWSER_PRESIGN_TTL_SEC,
  opts?: SignedDownloadUrlOptions,
): Promise<string> {
  try {
    assertOrgObjectKey(organizationId, key, {
      allowLegacyExportKey: opts?.allowLegacyExportKey,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Invalid file path";
    throw new ApiError({
      code: msg.includes("belong") ? "forbidden" : "bad_request",
      message: msg.includes("belong")
        ? "File does not belong to this workspace"
        : "Invalid file path",
    });
  }

  const { client, config, target } = await getOrgS3(organizationId, key, opts);

  const command = new GetObjectCommand({
    Bucket: config.bucket,
    Key: key,
    ...(opts?.asAttachment
      ? {
          ResponseContentDisposition: buildAttachmentDisposition(
            opts.asAttachment.filename,
          ),
          ...(opts.asAttachment.contentType
            ? { ResponseContentType: opts.asAttachment.contentType }
            : {}),
        }
      : {}),
  });

  await assertOrgSignedUrlAccess(target, organizationId, command);
  return getSignedUrl(client, command, {
    expiresIn: clampPresignTtl(expiresIn),
  });
}
