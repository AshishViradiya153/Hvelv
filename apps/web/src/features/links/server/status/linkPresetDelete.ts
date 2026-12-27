import "server-only";

import { tasks } from "@trigger.dev/sdk/v3";

import { and, db, eq } from "@hvelv/db";
import { LinkPreset } from "@hvelv/db/schema";

import type { DeletePresetImagesPayload } from "./deletePresetImages";
import { type LinkPresetCrudOutcome } from "./linkPresetShared";

export async function deleteLinkPresetCore(
  organizationId: string,
  linkPresetId: string,
): Promise<LinkPresetCrudOutcome<{ deleted: true }>> {
  const linkPreset = await db.query.LinkPreset.findFirst({
    columns: {
      id: true,
      metaImage: true,
      metaFavicon: true,
      watermarkConfigJson: true,
    },
    where: { id: linkPresetId, organizationId },
  });

  if (!linkPreset) {
    return {
      ok: false,
      error: "not_found",
      message: "Link preset not found",
    };
  }

  // Queue first: the task retries until the row is gone, so a trigger failure
  // cannot leave a deleted preset with orphaned storage objects.
  const cleanupPayload = {
    metaImage: linkPreset.metaImage ?? null,
    metaFavicon: linkPreset.metaFavicon ?? null,
    watermarkConfigJson: linkPreset.watermarkConfigJson ?? null,
    organizationId,
    presetId: linkPresetId,
  } satisfies DeletePresetImagesPayload;
  await tasks.trigger("delete-preset-images", cleanupPayload, {
    idempotencyKey: `delete-preset-images:${linkPresetId}`,
    // Dev has no retries; give the local delete a moment to commit first.
    delay: "2s",
  });

  await db
    .delete(LinkPreset)
    .where(
      and(
        eq(LinkPreset.id, linkPresetId),
        eq(LinkPreset.organizationId, organizationId),
      ),
    );

  return { ok: true, data: { deleted: true } };
}
