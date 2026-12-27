import type { WatermarkImageConfig } from "@/features/links/shared/utils/linkUtils";

import "server-only";

import { orgIdFromHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { deleteImage, uploadImage } from "@/lib/storage/imageStore";

import {
  canonicalizeWatermarkImage,
  parseStoredWatermarkImage,
} from "./watermarkImageConfig";

export interface SubmittedWatermarkImage {
  dataUrl?: string | undefined;
  url?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  scale?: number | undefined;
}

function isDataUrl(value: string): boolean {
  return value.startsWith("data:image/");
}

/** The inline image the caller submitted, if any. */
function submittedDataUrl(
  image: SubmittedWatermarkImage | null | undefined,
): string | undefined {
  if (!image) return undefined;
  if (typeof image.dataUrl === "string" && image.dataUrl) return image.dataUrl;
  if (typeof image.url === "string" && isDataUrl(image.url)) return image.url;
  return undefined;
}

/** True when resolving uploads a new object rather than reusing a URL, so callers can clean up failed writes. */
export function willUploadWatermarkImage(
  image: SubmittedWatermarkImage | null | undefined,
): boolean {
  return submittedDataUrl(image) !== undefined;
}

export async function uploadWatermarkImage(
  image: SubmittedWatermarkImage | null | undefined,
  organizationId: string,
): Promise<WatermarkImageConfig | undefined> {
  if (!image) return undefined;

  const rawDataUrl = submittedDataUrl(image);

  if (rawDataUrl) {
    const canonical = await canonicalizeWatermarkImage(rawDataUrl, image.scale);
    const url = await uploadImage({
      imageSource: canonical.dataUrl,
      organizationId,
      imageType: "watermark",
      imageSubtype: "logo",
    });
    return {
      url,
      width: canonical.width,
      height: canonical.height,
      scale: canonical.scale,
    };
  }

  if (typeof image.url === "string" && image.url) {
    const parsed = parseStoredWatermarkImage({
      url: image.url,
      width: image.width,
      height: image.height,
      scale: image.scale,
    });
    if (!parsed) return undefined;
    // A hosted URL names its owning workspace in the key prefix; referencing
    // another workspace's image would hotlink their asset into this link.
    if (orgIdFromHostedImageUrl(parsed.url) !== organizationId) {
      throw new Error("Refusing to reference an image from another workspace");
    }
    return parsed;
  }

  return undefined;
}

export async function deleteStoredWatermarkImage(
  image: { url?: string | undefined } | null | undefined,
  expectedOrganizationId?: string,
  strict?: boolean,
): Promise<void> {
  await deleteImage(image?.url, { expectedOrganizationId, strict });
}
