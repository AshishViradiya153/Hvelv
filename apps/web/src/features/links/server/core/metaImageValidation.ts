import "server-only";

import {
  isHostedImageUrl,
  orgIdFromHostedImageUrl,
} from "@/lib/storage/hostedImageUrl";
import { isServeableStoredImageUrl } from "@/lib/storage/imageUrl";

export type MetaImageCheck =
  | { ok: true }
  | { ok: false; code: "validation_failed" | "forbidden"; message: string };

/** Only workspace-owned, serveable image URLs may be stored on links or presets. */
export function checkMetaImages(
  metaImage: string | null | undefined,
  metaFavicon: string | null | undefined,
  organizationId: string,
): MetaImageCheck {
  const image = metaImage?.trim();
  const favicon = metaFavicon?.trim();
  if (
    (image && !isServeableStoredImageUrl(image)) ||
    (favicon && !isServeableStoredImageUrl(favicon))
  ) {
    return {
      ok: false,
      code: "validation_failed",
      message:
        "Meta image and favicon must be hosted image URLs. Upload the image instead of linking to an external URL.",
    };
  }
  if (
    (image &&
      isHostedImageUrl(image) &&
      orgIdFromHostedImageUrl(image) !== organizationId) ||
    (favicon &&
      isHostedImageUrl(favicon) &&
      orgIdFromHostedImageUrl(favicon) !== organizationId)
  ) {
    return {
      ok: false,
      code: "forbidden",
      message: "Meta image and favicon must belong to this workspace",
    };
  }
  return { ok: true };
}
