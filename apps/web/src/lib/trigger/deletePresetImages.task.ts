import "server-only";

import { task } from "@trigger.dev/sdk/v3";

import { db } from "@hvelv/db";

import {
  deletePresetImages,
  type DeletePresetImagesPayload,
} from "@/features/links/server/status/deletePresetImages";

/** Retry preset image cleanup after the row is gone so storage is not orphaned. */
export const deletePresetImagesTask = task({
  id: "delete-preset-images",
  // Wider than defaults: the row delete queued 2s ahead can take longer
  // under lock contention; exhausting attempts orphans the images forever.
  retry: {
    maxAttempts: 5,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 60000,
    factor: 2,
    randomize: true,
  },
  run: async (payload: DeletePresetImagesPayload) => {
    // The task is queued just before the row is deleted. If it starts first,
    // throw so Trigger retries instead of removing images from a live preset.
    const existing = await db.query.LinkPreset.findFirst({
      where: {
        id: payload.presetId,
        organizationId: payload.organizationId,
      },
      columns: { id: true },
    });
    if (existing) throw new Error("Link preset still exists; retry cleanup");

    await deletePresetImages(payload, payload.organizationId, payload.presetId);
  },
});
