import "server-only";

import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { deleteImage } from "@/lib/storage/imageStore";
import { deleteStoredWatermarkImage } from "@/lib/utils/watermark/watermarkImageUpload";

export type PresetImages = {
  metaImage: string | null;
  metaFavicon: string | null;
  watermarkConfigJson: unknown;
};

export type DeletePresetImagesPayload = PresetImages & {
  organizationId: string;
  presetId: string;
};

/** Throws if any hosted object is left, so callers retry the whole cleanup instead of leaking storage. */
export async function deletePresetImages(
  preset: PresetImages,
  organizationId: string,
  presetId: string,
): Promise<void> {
  const { metaImage, metaFavicon } = preset;
  const cleanups: Array<() => Promise<unknown>> = [];
  if (metaImage && isHostedImageUrl(metaImage)) {
    cleanups.push(() =>
      deleteImage(metaImage, {
        strict: true,
        expectedOrganizationId: organizationId,
      }),
    );
  }
  if (metaFavicon && isHostedImageUrl(metaFavicon)) {
    cleanups.push(() =>
      deleteImage(metaFavicon, {
        strict: true,
        expectedOrganizationId: organizationId,
      }),
    );
  }
  cleanups.push(() =>
    deleteStoredWatermarkImage(
      (
        preset.watermarkConfigJson as {
          image?: { url?: string | undefined } | undefined;
        } | null
      )?.image,
      organizationId,
      true,
    ),
  );

  const results = await Promise.allSettled(cleanups.map((run) => run()));
  const failures = results.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (failures.length > 0) {
    throw new Error(
      `[linkPreset] image cleanup failed for ${presetId}: ${failures.length}/${cleanups.length} objects remain (${failures.map((failure) => String(failure.reason)).join("; ")})`,
    );
  }
}
