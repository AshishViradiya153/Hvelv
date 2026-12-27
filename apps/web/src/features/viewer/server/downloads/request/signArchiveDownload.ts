import "server-only";

import type { DownloadRow } from "@/features/viewer/server/downloads/request/canAccessDownload.ts";
import { ApiError } from "@/lib/api/errors";
import {
  BROWSER_PRESIGN_TTL_SEC,
  getSignedDownloadUrl,
} from "@/lib/storage/signedUrl";
import { fromFields } from "@/lib/storage/storageTarget";

import { claimArchiveDownload } from "./claimArchiveDownload";

export async function signArchiveDownload(ready: DownloadRow): Promise<{
  url: string;
  zipFileName: string;
}> {
  if (!ready.zipKey || !ready.zipFileName) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Download is not ready",
    });
  }
  const now = new Date();
  if (!(await claimArchiveDownload({ id: ready.id, now }))) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "This download is no longer available",
    });
  }
  const url = await getSignedDownloadUrl(
    ready.zipKey,
    ready.organizationId,
    BROWSER_PRESIGN_TTL_SEC,
    {
      asAttachment: { filename: ready.zipFileName },
      target: fromFields(ready),
      // Pre-fix archives live at the bucket root; the loaded row vouches for
      // the org, the key alone cannot.
      allowLegacyExportKey: true,
    },
  );
  return { url, zipFileName: ready.zipFileName };
}
