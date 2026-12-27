import "server-only";

import type { WatermarkConfig } from "@/features/links/shared/utils/linkUtils";
import { readCappedBytes } from "@/lib/api/bodyLimit";
import { discardResponseBody, fetchStorageUrl } from "@/lib/storage/safeFetch";
import {
  watermarkOoxmlBuffer,
  type OoxmlFileKind,
} from "@/lib/utils/watermark/ooxmlWatermark";
import type { WatermarkViewerStamp } from "@/lib/utils/watermark/watermarkUtils";

const MAX_BYTES = 50 * 1024 * 1024;

export async function fetchWatermarkedOoxml(input: {
  downloadUrl: string;
  kind: Exclude<OoxmlFileKind, null>;
  watermarkConfig: WatermarkConfig;
  viewerStamp: Partial<WatermarkViewerStamp>;
}): Promise<Buffer> {
  const response = await fetchStorageUrl(input.downloadUrl);
  if (!response.ok) {
    discardResponseBody(response);
    throw new Error("Error downloading file");
  }
  const original = Buffer.from(
    await readCappedBytes(
      response,
      MAX_BYTES,
      "Watermarked Office documents must be 50 MB or smaller",
    ),
  );
  return watermarkOoxmlBuffer(
    original,
    input.kind,
    input.watermarkConfig,
    input.viewerStamp,
  );
}
