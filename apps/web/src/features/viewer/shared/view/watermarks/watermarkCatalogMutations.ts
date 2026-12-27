"use client";

import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  applyCreatedWatermark,
  applyCreatedWatermarks,
  applyDeletedWatermark,
  applyDeletedWatermarks,
  applyUpdatedWatermark,
  createPendingWatermarkId,
  isPendingWatermarkId,
  reconcilePendingWatermark,
  watermarksCatalogStore,
  type WatermarkPreset,
} from "@/features/viewer/shared/view/watermarks/watermarksCatalog.ts";
import {
  createWatermarkConfig,
  deleteWatermarkConfig,
  updateWatermarkConfig,
} from "@/lib/actions/watermark";
import {
  catalogFail,
  catalogWriteOptions,
  guardCatalogSync,
  PendingCreateRegistry,
  type CatalogMutation,
} from "@/lib/local-first";
import type { WatermarkValues } from "@/lib/utils/watermark/watermarkConfigSchemas";

function reconcile(orgSlug: string, organizationId?: string): void {
  watermarksCatalogStore.scheduleReconcile(orgSlug, undefined, organizationId);
}

/** A thrown action (network) must take the same rollback path as
 * `{ success: false }`; otherwise the optimistic write never reconciles. */
async function attemptAction<
  T extends { success: boolean; error?: string | undefined },
>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    return { success: false } as T;
  }
}

function buildOptimistic(input: WatermarkValues, id: string): WatermarkPreset {
  const now = new Date().toISOString();
  return {
    id,
    name: input.name,
    text: input.text ?? "",
    image: input.image,
    isTiled: input.isTiled,
    position: input.position,
    rotation: input.rotation,
    color: input.color,
    fontSize: input.fontSize,
    opacity: input.opacity,
    fontFamily: input.fontFamily,
    applyOn: input.applyOn,
    linkCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** Deleted locally while create was still in flight. */
const pendingCreates = new PendingCreateRegistry();

function toIso(value: Date | string): string {
  return typeof value === "string" ? value : value.toISOString();
}

function fromServer(
  data: {
    id: string;
    name: string;
    text: string;
    isTiled: boolean;
    position: string;
    rotation: number;
    color: string;
    fontSize: number;
    opacity: number;
    fontFamily?: string | undefined;
    image?: WatermarkPreset["image"];
    applyOn?: "both" | "view" | "download" | undefined;
    createdAt: Date | string;
    updatedAt: Date | string;
  },
  linkCount = 0,
): WatermarkPreset {
  return {
    id: data.id,
    name: data.name,
    text: data.text,
    isTiled: data.isTiled,
    position: data.position,
    rotation: data.rotation,
    color: data.color,
    fontSize: data.fontSize,
    opacity: data.opacity,
    fontFamily: data.fontFamily,
    image: data.image,
    applyOn: data.applyOn,
    linkCount,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

/** Swap pending id → real id, or undo if abandoned. */
async function confirmCreate(
  orgSlug: string,
  pendingId: string,
  organizationId: string,
  input: WatermarkValues,
  translate: MsgTr,
): Promise<CatalogMutation<WatermarkPreset>> {
  let result;
  try {
    result = await createWatermarkConfig({ ...input, organizationId });
  } catch {
    pendingCreates.takeAbandoned(pendingId);
    // Roll the pending optimistic row back out, or it strands in the
    // catalog (and IDB) until some later reconcile happens to run.
    await applyDeletedWatermark(
      orgSlug,
      pendingId,
      catalogWriteOptions(organizationId),
    ).catch(() => undefined);
    reconcile(orgSlug, organizationId);
    return catalogFail(
      undefined,
      translate(msg`Failed to create watermark config`),
    );
  }

  if (pendingCreates.takeAbandoned(pendingId)) {
    if (result.success) {
      await attemptAction(() =>
        deleteWatermarkConfig({
          id: result.data.id,
          organizationId,
        }),
      );
    }
    reconcile(orgSlug, organizationId);
    return catalogFail(
      undefined,
      translate(msg`Watermark was deleted before sync completed`),
      true,
    );
  }

  if (result.success) {
    const confirmed = await reconcilePendingWatermark(
      orgSlug,
      pendingId,
      fromServer(result.data, 0),
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    return { ok: true, data: confirmed };
  }

  await applyDeletedWatermark(
    orgSlug,
    pendingId,
    catalogWriteOptions(organizationId),
  );
  reconcile(orgSlug, organizationId);
  return catalogFail(
    result.error,
    translate(msg`Failed to create watermark config`),
  );
}

/** Instant UI create; await `sync` for the real server id. */
export async function createWatermarkOptimistic(
  orgSlug: string,
  organizationId: string,
  input: WatermarkValues,
  translate: MsgTr,
): Promise<{
  item: WatermarkPreset;
  sync: Promise<CatalogMutation<WatermarkPreset>>;
}> {
  const pendingId = createPendingWatermarkId();
  const item = buildOptimistic(input, pendingId);

  watermarksCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyCreatedWatermark(
    orgSlug,
    item,
    catalogWriteOptions(organizationId),
  );

  return {
    item,
    sync: guardCatalogSync(
      confirmCreate(orgSlug, pendingId, organizationId, input, translate),
      translate(msg`Failed to create watermark config`),
    ),
  };
}

export async function updateWatermarkOptimistic(
  orgSlug: string,
  organizationId: string,
  id: string,
  input: WatermarkValues,
  previous: WatermarkPreset,
  translate: MsgTr,
): Promise<{
  item: WatermarkPreset;
  sync: Promise<CatalogMutation<WatermarkPreset>>;
}> {
  if (isPendingWatermarkId(id)) {
    return {
      item: previous,
      sync: Promise.resolve(
        catalogFail(
          undefined,
          translate(
            msg`Watermark is still being created. Try again in a moment.`,
          ),
        ),
      ),
    };
  }

  const optimistic: WatermarkPreset = {
    ...previous,
    ...input,
    text: input.text ?? previous.text,
    updatedAt: new Date().toISOString(),
  };

  watermarksCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyUpdatedWatermark(
    orgSlug,
    optimistic,
    previous,
    catalogWriteOptions(organizationId),
  );

  const sync = (async (): Promise<CatalogMutation<WatermarkPreset>> => {
    const result = await attemptAction(() =>
      updateWatermarkConfig({
        id,
        organizationId,
        ...input,
      }),
    );

    if (result.success) {
      const confirmed = fromServer(result.data, previous.linkCount);
      await applyUpdatedWatermark(
        orgSlug,
        confirmed,
        optimistic,
        catalogWriteOptions(organizationId),
      );
      reconcile(orgSlug, organizationId);
      return { ok: true, data: confirmed };
    }

    await applyUpdatedWatermark(
      orgSlug,
      previous,
      optimistic,
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    return catalogFail(
      result.error,
      translate(msg`Failed to update watermark config`),
    );
  })();

  return {
    item: optimistic,
    sync: guardCatalogSync(
      sync,
      translate(msg`Failed to update watermark config`),
    ),
  };
}

export async function deleteWatermarkOptimistic(
  orgSlug: string,
  organizationId: string,
  item: WatermarkPreset,
  translate: MsgTr,
): Promise<{ sync: Promise<CatalogMutation<void>> }> {
  watermarksCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  if (isPendingWatermarkId(item.id)) {
    pendingCreates.abandon(item.id);
    await applyDeletedWatermark(
      orgSlug,
      item.id,
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    return { sync: Promise.resolve({ ok: true, data: undefined }) };
  }

  await applyDeletedWatermark(
    orgSlug,
    item.id,
    catalogWriteOptions(organizationId),
  );

  const sync = (async (): Promise<CatalogMutation<void>> => {
    const result = await attemptAction(() =>
      deleteWatermarkConfig({
        id: item.id,
        organizationId,
      }),
    );

    if (result.success) {
      reconcile(orgSlug, organizationId);
      return { ok: true, data: undefined };
    }

    await applyCreatedWatermark(
      orgSlug,
      item,
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    return catalogFail(
      result.error,
      translate(msg`Failed to delete watermark config`),
    );
  })();

  return {
    sync: guardCatalogSync(
      sync,
      translate(msg`Failed to delete watermark config`),
    ),
  };
}

export async function deleteWatermarksOptimistic(
  orgSlug: string,
  organizationId: string,
  items: WatermarkPreset[],
): Promise<{ ok: boolean; failedCount: number }> {
  if (items.length === 0) return { ok: true, failedCount: 0 };

  watermarksCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  const confirmed = items.filter((w) => !isPendingWatermarkId(w.id));
  for (const item of items) {
    if (isPendingWatermarkId(item.id)) pendingCreates.abandon(item.id);
  }

  await applyDeletedWatermarks(
    orgSlug,
    items.map((w) => w.id),
    catalogWriteOptions(organizationId),
  );

  if (confirmed.length === 0) {
    reconcile(orgSlug, organizationId);
    return { ok: true, failedCount: 0 };
  }

  const settled = await Promise.allSettled(
    confirmed.map((item) =>
      deleteWatermarkConfig({ id: item.id, organizationId }),
    ),
  );

  const failed = confirmed.filter((_, i) => {
    const r = settled[i];
    return r?.status !== "fulfilled" || !r.value.success;
  });
  if (failed.length > 0) {
    await applyCreatedWatermarks(
      orgSlug,
      failed,
      catalogWriteOptions(organizationId),
    );
  }

  reconcile(orgSlug, organizationId);
  return { ok: failed.length === 0, failedCount: failed.length };
}
