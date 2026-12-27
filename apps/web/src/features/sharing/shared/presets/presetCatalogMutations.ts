"use client";

import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  applyCreatedPreset,
  applyCreatedPresets,
  applyDeletedPreset,
  applyDeletedPresets,
  applySetDefaultPreset,
  applyUnsetDefaultPreset,
  applyUpdatedPreset,
  presetsCatalogStore,
  type LinkPreset,
} from "@/features/sharing/shared/presets/presetsCatalog.ts";
import {
  deleteLinkPreset,
  setDefaultLinkPreset,
  unsetDefaultLinkPreset,
} from "@/lib/actions/linkPreset";
import {
  catalogFail,
  guardCatalogSync,
  type CatalogMutation,
} from "@/lib/local-first";

function catalogWriteOptions(organizationId?: string) {
  return { revalidate: false as const, organizationId };
}

function reconcile(orgSlug: string, organizationId?: string): void {
  presetsCatalogStore.scheduleReconcile(orgSlug, undefined, organizationId);
}

/** A thrown action (network) must take the same rollback path as
 * `{ success: false }`; otherwise the optimistic write never reconciles. */
async function attemptAction(
  run: () => Promise<{ success: boolean; error?: string | undefined }>,
): Promise<{ success: boolean; error?: string | undefined }> {
  try {
    return await run();
  } catch {
    return { success: false };
  }
}

export async function applyLeanPresetCreated(
  orgSlug: string,
  organizationId: string,
  preset: Pick<LinkPreset, "id" | "name"> &
    Partial<Pick<LinkPreset, "isDefault" | "createdAt" | "updatedAt">>,
): Promise<void> {
  presetsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyCreatedPreset(
    orgSlug,
    {
      id: preset.id,
      name: preset.name,
      isDefault: preset.isDefault ?? false,
      createdAt: preset.createdAt,
      updatedAt: preset.updatedAt,
    },
    catalogWriteOptions(organizationId),
  );
  reconcile(orgSlug, organizationId);
}

export async function applyLeanPresetUpdated(
  orgSlug: string,
  organizationId: string,
  preset: Pick<LinkPreset, "id" | "name"> &
    Partial<Pick<LinkPreset, "isDefault" | "createdAt" | "updatedAt">>,
): Promise<void> {
  presetsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyUpdatedPreset(
    orgSlug,
    {
      id: preset.id,
      name: preset.name,
      isDefault: preset.isDefault,
      createdAt: preset.createdAt,
      updatedAt: preset.updatedAt ?? new Date().toISOString(),
    },
    undefined,
    catalogWriteOptions(organizationId),
  );
  reconcile(orgSlug, organizationId);
}

export async function deletePresetOptimistic(
  orgSlug: string,
  organizationId: string,
  preset: LinkPreset,
  translate: MsgTr,
): Promise<{ sync: Promise<CatalogMutation<void>> }> {
  presetsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyDeletedPreset(
    orgSlug,
    preset.id,
    catalogWriteOptions(organizationId),
  );

  const sync = (async (): Promise<CatalogMutation<void>> => {
    const result = await attemptAction(() =>
      deleteLinkPreset({ id: preset.id, organizationId }),
    );

    if (result.success) {
      reconcile(orgSlug, organizationId);
      return { ok: true, data: undefined };
    }

    await applyCreatedPreset(
      orgSlug,
      preset,
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    return catalogFail(
      result.error,
      translate(msg`Failed to delete link preset`),
    );
  })();

  return {
    sync: guardCatalogSync(sync, translate(msg`Failed to sync link preset`)),
  };
}

export async function deletePresetsOptimistic(
  orgSlug: string,
  organizationId: string,
  presets: LinkPreset[],
): Promise<{ ok: boolean; failedCount: number }> {
  if (presets.length === 0) return { ok: true, failedCount: 0 };

  presetsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyDeletedPresets(
    orgSlug,
    presets.map((p) => p.id),
    catalogWriteOptions(organizationId),
  );

  const settled = await Promise.allSettled(
    presets.map((p) => deleteLinkPreset({ id: p.id, organizationId })),
  );

  const failed = presets.filter((_, i) => {
    const r = settled[i];
    return r?.status !== "fulfilled" || !r.value.success;
  });
  if (failed.length > 0) {
    await applyCreatedPresets(
      orgSlug,
      failed,
      catalogWriteOptions(organizationId),
    );
  }

  reconcile(orgSlug, organizationId);
  return { ok: failed.length === 0, failedCount: failed.length };
}

/** Optimistic setDefault - clears other defaults in one patch. */
export async function setDefaultPresetOptimistic(
  orgSlug: string,
  organizationId: string,
  preset: LinkPreset,
  translate: MsgTr,
): Promise<{ sync: Promise<CatalogMutation<void>> }> {
  presetsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  const prevDefaultId = await applySetDefaultPreset(
    orgSlug,
    preset.id,
    catalogWriteOptions(organizationId),
  );

  const sync = (async (): Promise<CatalogMutation<void>> => {
    const result = await attemptAction(() =>
      setDefaultLinkPreset({
        id: preset.id,
        organizationId,
      }),
    );

    if (result.success) {
      reconcile(orgSlug, organizationId);
      return { ok: true, data: undefined };
    }

    await applyUnsetDefaultPreset(
      orgSlug,
      preset.id,
      catalogWriteOptions(organizationId),
    );
    if (prevDefaultId) {
      await applySetDefaultPreset(
        orgSlug,
        prevDefaultId,
        catalogWriteOptions(organizationId),
      );
    }
    reconcile(orgSlug, organizationId);
    return catalogFail(
      result.error,
      translate(msg`Failed to set default link preset`),
    );
  })();

  return {
    sync: guardCatalogSync(sync, translate(msg`Failed to sync link preset`)),
  };
}

export async function unsetDefaultPreset(
  orgSlug: string,
  organizationId: string,
  preset: LinkPreset,
  translate: MsgTr,
): Promise<{ sync: Promise<CatalogMutation<void>> }> {
  presetsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyUnsetDefaultPreset(
    orgSlug,
    preset.id,
    catalogWriteOptions(organizationId),
  );

  const sync = (async (): Promise<CatalogMutation<void>> => {
    const result = await attemptAction(() =>
      unsetDefaultLinkPreset({
        id: preset.id,
        organizationId,
      }),
    );

    if (result.success) {
      reconcile(orgSlug, organizationId);
      return { ok: true, data: undefined };
    }

    if (preset.isDefault) {
      await applySetDefaultPreset(
        orgSlug,
        preset.id,
        catalogWriteOptions(organizationId),
      );
    }
    reconcile(orgSlug, organizationId);
    return catalogFail(
      result.error,
      translate(msg`Failed to remove default link preset`),
    );
  })();

  return {
    sync: guardCatalogSync(sync, translate(msg`Failed to sync link preset`)),
  };
}
