"use client";

/** Lean catalog (IDB + ETag + cross-tab); fat detail stays network-backed. */
import { z } from "zod";

import {
  linkPresetListItemSchema,
  linkPresetListPayloadSchema,
} from "@hvelv/shared/api/schemas/link-presets";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { defined } from "@/lib/defined";
import {
  CatalogIdbCache,
  OrgCatalogStore,
  registerCatalogStore,
} from "@/lib/local-first";

export interface LinkPreset {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}
export interface LinkPresets {
  linkPresets: LinkPreset[];
  total: number;
  /** From server only - never invent client-side. */
  etag: string | null;
  localRevision?: number | undefined;
  lastSyncedAt?: number | null | undefined;
}
/** The catalog may hold either wire strings or Dates from IDB/optimistic writes. */
const linkPresetCatalogSchema = linkPresetListItemSchema.extend({
  createdAt: z.union([z.string(), z.coerce.date()]),
  updatedAt: z.union([z.string(), z.coerce.date()]),
});

const presetsResponseSchema = linkPresetListPayloadSchema
  .omit({ etag: true })
  .extend({
    linkPresets: z.array(linkPresetCatalogSchema),
    total: z.number().int().nonnegative(),
  });

/** Bump when the IDB payload shape changes. */
const PRESETS_CATALOG_VERSION = 2;
/** Cross-tab patch message (not a full catalog reload). */
type PresetMutation =
  | {
      type: "created";
      orgSlug: string;
      preset: LinkPreset;
    }
  | {
      type: "updated";
      orgSlug: string;
      preset: LinkPreset;
    }
  | {
      type: "deleted";
      orgSlug: string;
      presetId: string;
    }
  | {
      type: "deletedMany";
      orgSlug: string;
      presetIds: string[];
    }
  | {
      type: "setDefault";
      orgSlug: string;
      presetId: string;
    }
  | {
      type: "unsetDefault";
      orgSlug: string;
      presetId: string;
    };
type PresetsCachePayload = {
  linkPresets: LinkPreset[];
  total: number;
};
type WriteOptions = {
  revalidate?: boolean | undefined;
  organizationId?: string | undefined;
};
type PresetFields = {
  id: string;
  name: string;
  isDefault?: boolean | undefined;
  createdAt?: Date | string | undefined;
  updatedAt?: Date | string | undefined;
};
function meta(current: LinkPresets | undefined) {
  return {
    etag: current?.etag ?? null,
    localRevision: current?.localRevision,
    lastSyncedAt: current?.lastSyncedAt,
  };
}
function applyPresetMutation(
  current: LinkPresets | undefined,
  message: PresetMutation,
): LinkPresets {
  const linkPresets = current?.linkPresets ?? [];
  const m = meta(current);
  if (message.type === "created") {
    if (linkPresets.some((linkPreset) => linkPreset.id === message.preset.id)) {
      return { linkPresets, total: linkPresets.length, ...m };
    }
    const next = [message.preset, ...linkPresets];
    return { linkPresets: next, total: next.length, ...m };
  }
  if (message.type === "updated") {
    const next = linkPresets.map((linkPreset) =>
      linkPreset.id === message.preset.id
        ? { ...linkPreset, ...message.preset }
        : linkPreset,
    );
    return { linkPresets: next, total: next.length, ...m };
  }
  if (message.type === "deleted") {
    const next = linkPresets.filter(
      (linkPreset) => linkPreset.id !== message.presetId,
    );
    return { linkPresets: next, total: next.length, ...m };
  }
  if (message.type === "deletedMany") {
    const remove = new Set(message.presetIds);
    const next = linkPresets.filter((linkPreset) => !remove.has(linkPreset.id));
    return { linkPresets: next, total: next.length, ...m };
  }
  if (message.type === "setDefault") {
    const next = linkPresets.map((linkPreset) => ({
      ...linkPreset,
      isDefault: linkPreset.id === message.presetId,
      updatedAt:
        linkPreset.id === message.presetId
          ? new Date().toISOString()
          : linkPreset.updatedAt,
    }));
    return { linkPresets: next, total: next.length, ...m };
  }
  const next = linkPresets.map((linkPreset) =>
    linkPreset.id === message.presetId
      ? { ...linkPreset, isDefault: false, updatedAt: new Date().toISOString() }
      : linkPreset,
  );
  return { linkPresets: next, total: next.length, ...m };
}
const presetsIdb = new CatalogIdbCache<PresetsCachePayload>({
  family: "catalog-presets",
  schemaVersion: PRESETS_CATALOG_VERSION,
});
export const presetsCatalogStore = new OrgCatalogStore<
  LinkPresets,
  PresetMutation,
  PresetsCachePayload
>({
  name: "link-presets",
  channelName: "hvelv-link-presets",
  buildKey: (orgSlug, organizationId) =>
    orgDataKey("/api/v1/link-presets", orgSlug, organizationId) ??
    `/api/v1/link-presets?slug=${encodeURIComponent(orgSlug)}`,
  idb: presetsIdb,
  toList: (payload, etag) => ({
    linkPresets: payload.linkPresets,
    total: payload.total,
    etag,
  }),
  toPayload: (list) => ({
    linkPresets: list.linkPresets,
    total: list.total,
  }),
  applyMessage: applyPresetMutation,
  parseResponse: (json) => {
    const inner =
      json !== null && typeof json === "object" && "data" in json
        ? json.data
        : json;
    const parsed = presetsResponseSchema.safeParse(inner);
    if (!parsed.success) {
      throw new Error("Invalid API response");
    }
    return {
      linkPresets: parsed.data.linkPresets,
      total: parsed.data.total,
    };
  },
});
registerCatalogStore(presetsCatalogStore);
function toPresetItem(fields: PresetFields, previous?: LinkPreset): LinkPreset {
  const now = new Date().toISOString();
  return {
    id: fields.id,
    name: fields.name,
    isDefault: fields.isDefault ?? previous?.isDefault ?? false,
    createdAt: fields.createdAt ?? previous?.createdAt ?? now,
    updatedAt: fields.updatedAt ?? now,
  };
}
export async function applyCreatedPreset(
  orgSlug: string,
  fields: PresetFields,
  options?: WriteOptions,
): Promise<LinkPreset> {
  const preset = toPresetItem(fields);
  await presetsCatalogStore.writeThrough(
    orgSlug,
    (current) =>
      applyPresetMutation(current, { type: "created", orgSlug, preset }),
    { type: "created", orgSlug, preset },
    options,
  );
  return preset;
}
/** Restore many presets in one write (bulk-delete rollback). */
export async function applyCreatedPresets(
  orgSlug: string,
  presets: LinkPreset[],
  options?: WriteOptions,
): Promise<void> {
  if (presets.length === 0) return;
  if (presets.length === 1) {
    await applyCreatedPreset(orgSlug, defined(presets[0]), options);
    return;
  }
  await presetsCatalogStore.writeThrough(
    orgSlug,
    (current) => {
      let next = current;
      for (const preset of presets) {
        next = applyPresetMutation(next, {
          type: "created",
          orgSlug,
          preset,
        });
      }
      return next as LinkPresets;
    },
    undefined,
    options,
  );
  presetsCatalogStore.publishMany(
    presets.map((preset) => ({ type: "created" as const, orgSlug, preset })),
  );
}
export async function applyUpdatedPreset(
  orgSlug: string,
  fields: PresetFields,
  previous?: LinkPreset,
  options?: WriteOptions,
): Promise<LinkPreset> {
  let preset: LinkPreset | undefined;
  await presetsCatalogStore.writeThrough(
    orgSlug,
    (current) => {
      const existing =
        previous ?? current?.linkPresets.find((p) => p.id === fields.id);
      preset = toPresetItem(fields, existing);
      return applyPresetMutation(current, {
        type: "updated",
        orgSlug,
        preset,
      });
    },
    undefined,
    options,
  );
  const confirmed = preset ?? toPresetItem(fields, previous);
  presetsCatalogStore.publish({
    type: "updated",
    orgSlug,
    preset: confirmed,
  });
  return confirmed;
}
export async function applyDeletedPreset(
  orgSlug: string,
  presetId: string,
  options?: WriteOptions,
): Promise<void> {
  await presetsCatalogStore.writeThrough(
    orgSlug,
    (current) =>
      applyPresetMutation(current, { type: "deleted", orgSlug, presetId }),
    { type: "deleted", orgSlug, presetId },
    options,
  );
}
export async function applyDeletedPresets(
  orgSlug: string,
  presetIds: string[],
  options?: WriteOptions,
): Promise<void> {
  if (presetIds.length === 0) return;
  if (presetIds.length === 1) {
    await applyDeletedPreset(orgSlug, defined(presetIds[0]), options);
    return;
  }
  await presetsCatalogStore.writeThrough(
    orgSlug,
    (current) =>
      applyPresetMutation(current, {
        type: "deletedMany",
        orgSlug,
        presetIds,
      }),
    { type: "deletedMany", orgSlug, presetIds },
    options,
  );
}
/** Returns prior default id for rollback. */
export async function applySetDefaultPreset(
  orgSlug: string,
  presetId: string,
  options?: WriteOptions,
): Promise<string | null> {
  let prevDefaultId: string | null = null;
  await presetsCatalogStore.writeThrough(
    orgSlug,
    (current) => {
      prevDefaultId = current?.linkPresets.find((p) => p.isDefault)?.id ?? null;
      return applyPresetMutation(current, {
        type: "setDefault",
        orgSlug,
        presetId,
      });
    },
    { type: "setDefault", orgSlug, presetId },
    options,
  );
  return prevDefaultId;
}
export async function applyUnsetDefaultPreset(
  orgSlug: string,
  presetId: string,
  options?: WriteOptions,
): Promise<void> {
  await presetsCatalogStore.writeThrough(
    orgSlug,
    (current) =>
      applyPresetMutation(current, {
        type: "unsetDefault",
        orgSlug,
        presetId,
      }),
    { type: "unsetDefault", orgSlug, presetId },
    options,
  );
}
