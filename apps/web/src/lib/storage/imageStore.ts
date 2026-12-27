import "server-only";

import { prepareImage } from "@/lib/utils/file/prepareImage";

import {
  hostedImageKey,
  isHostedImageUrl,
  orgIdFromHostedImageUrl,
} from "./hostedImageUrl";
import { buildImageKey, deleteR2Image, putR2Image } from "./r2Images";

type ImageType = "metadata" | "profile" | "watermark";

export interface UploadImageOptions {
  imageSource: string;
  organizationId: string;
  imageType: ImageType;
  imageSubtype: string;
  identifier?: string | undefined;
}

interface ImageDeletion {
  strict?: boolean | undefined;
  expectedOrganizationId?: string | undefined;
}

function decodeDataUrl(dataUrl: string): Buffer {
  const base64Payload = dataUrl.split(",")[1];
  if (!base64Payload) {
    throw new Error("Invalid data URL: missing base64 data");
  }
  return Buffer.from(base64Payload, "base64");
}

// Security control: always fatal, never swallowed by the strict flag.
function assertSameOrganization(
  imageUrl: string,
  expectedOrganizationId?: string,
): void {
  if (!expectedOrganizationId) return;
  const urlOrganizationId = orgIdFromHostedImageUrl(imageUrl);
  if (urlOrganizationId && urlOrganizationId !== expectedOrganizationId) {
    throw new Error("Refusing to delete an image from another workspace");
  }
}

export async function uploadImage(
  options: UploadImageOptions,
): Promise<string> {
  const { imageSource, organizationId, imageType, imageSubtype, identifier } =
    options;

  if (!imageSource.trim()) {
    return "";
  }

  const trimmed = imageSource.trim();

  // Hosted URLs are already in our bucket — only the org check applies.
  if (isHostedImageUrl(trimmed)) {
    const urlOrganizationId = orgIdFromHostedImageUrl(trimmed);
    if (urlOrganizationId && urlOrganizationId !== organizationId) {
      throw new Error("Refusing to store an image from another workspace");
    }
  }

  if (!trimmed.startsWith("data:image/")) {
    if (!/^https:\/\//i.test(trimmed)) {
      throw new Error(
        "Stored image references must be https URLs or data:image/ payloads",
      );
    }
    return trimmed;
  }

  // The data URL's declared MIME is the client's claim; prepareImage sniffs the bytes.
  const image = await prepareImage(decodeDataUrl(trimmed));
  if (!image) {
    throw new Error("Unsupported or invalid image");
  }

  const key = buildImageKey({
    organizationId,
    imageType,
    imageSubtype,
    identifier,
    filename: `image.${image.extension}`,
  });

  return putR2Image({
    key,
    body: image.bytes,
    contentType: image.contentType,
  });
}

export async function discardUploadedImages(
  urls: readonly string[],
  organizationId: string,
): Promise<void> {
  await Promise.all(
    urls.map(async (url) => {
      if (!url) return;
      try {
        await deleteImage(url, { expectedOrganizationId: organizationId });
      } catch (error) {
        console.error(
          "Failed to discard orphaned image:",
          hostedImageKey(url) ?? "unknown-key",
          error,
        );
      }
    }),
  );
}

export async function deleteImage(
  imageUrl: string | null | undefined,
  options?: ImageDeletion,
): Promise<void> {
  if (!imageUrl?.trim()) {
    return;
  }

  const trimmedUrl = imageUrl.trim();

  if (!isHostedImageUrl(trimmedUrl)) {
    console.warn(
      `Skipping delete for non-hosted image URL: ${trimmedUrl.slice(0, 64)}`,
    );
    return;
  }

  assertSameOrganization(trimmedUrl, options?.expectedOrganizationId);

  try {
    const key = hostedImageKey(trimmedUrl);
    if (!key) {
      throw new Error(`Cannot derive object key from image URL: ${trimmedUrl}`);
    }

    await deleteR2Image(key);
  } catch (error) {
    console.error(
      `Failed to delete image: ${hostedImageKey(trimmedUrl) ?? "unknown-key"}`,
      error,
    );
    if (options?.strict) {
      throw error;
    }
  }
}
