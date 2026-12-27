import "server-only";

import type { DocumentStorageType } from "@hvelv/db";

import type { Organization } from "@/lib/api/context";
import { orgS3Options } from "@/lib/storage/s3Client";
import {
  BROWSER_PRESIGN_TTL_SEC,
  getSignedDownloadUrl,
  MAX_PRESIGN_TTL_SEC,
} from "@/lib/storage/signedUrl";
import {
  targetForVersionRow,
  versionS3Key,
  type VersionRow,
} from "@/lib/storage/versionKey";

type VersionForDownload = VersionRow & {
  originalFileName: string | null;
  storageType: DocumentStorageType;
};

export async function signOrgDownload(opts: {
  context: { organization: Organization };
  organizationId: string;
  version: VersionForDownload;
  docName: string;
  expiresIn?: number | undefined;
}): Promise<{
  downloadUrl: string;
  fileName: string;
  directDownload: boolean;
  /** When `downloadUrl` stops working; request a new grant after it. */
  expiresAt: Date;
}> {
  const { context, organizationId, version, docName, expiresIn } = opts;

  const fileName = version.originalFileName || docName;
  const ttl = Math.min(
    Math.max(expiresIn ?? BROWSER_PRESIGN_TTL_SEC, 1),
    MAX_PRESIGN_TTL_SEC,
  );
  const expiresAt = new Date(Date.now() + ttl * 1000);
  const stampedTarget = targetForVersionRow(version);
  const downloadUrl = await getSignedDownloadUrl(
    versionS3Key(version, organizationId),
    organizationId,
    ttl,
    {
      ...orgS3Options({ organization: context.organization }, organizationId),
      ...(stampedTarget ? { target: stampedTarget } : {}),
      asAttachment: { filename: fileName },
    },
  );

  return {
    downloadUrl,
    fileName,
    directDownload: true,
    expiresAt,
  };
}
