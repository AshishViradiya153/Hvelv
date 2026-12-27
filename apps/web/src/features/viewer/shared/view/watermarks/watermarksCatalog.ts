"use client";

/** Server is the source of truth; IDB + ETag + cross-tab mirror it. */
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { defined } from "@/lib/defined";
import {
  CatalogIdbCache,
  OrgCatalogStore,
  registerCatalogStore,
} from "@/lib/local-first";

export interface WatermarkPreset {
  id: string;
  name: string;
  text: string;
  image?:
    | {
        dataUrl?: string | undefined;
        url?: string | undefined;
        width: number;
        height: number;
        scale: number;
      }
    | undefined;
  isTiled: boolean;
  position: string;
  rotation: number;
  color: string;
  fontSize: number;
  opacity: number;
  fontFamily?: string | undefined;
  applyOn?: "both" | "view" | "download" | undefined;
  linkCount: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}
export interface Watermarks {
  watermarkConfigs: WatermarkPreset[];
  total: number;
  etag: string | null;
  localRevision?: number | undefined;
  lastSyncedAt?: number | null | undefined;
}
const watermarkPresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  text: z.string(),
  image: z
    .object({
      dataUrl: z.string().optional(),
      url: z.string().optional(),
      width: z.number(),
      height: z.number(),
      scale: z.number(),
    })
    .nullable()
    .optional(),
  isTiled: z.boolean(),
  position: z.string(),
  rotation: z.number(),
  color: z.string(),
  fontSize: z.number(),
  opacity: z.number(),
  fontFamily: z.string().nullable().optional(),
  applyOn: z.enum(["both", "view", "download"]).nullable().optional(),
  linkCount: z.number(),
  createdAt: z.union([z.string(), z.coerce.date()]),
  updatedAt: z.union([z.string(), z.coerce.date()]),
});

const watermarksResponseSchema = z.object({
  watermarkConfigs: z.array(watermarkPresetSchema),
  total: z.number().int().nonnegative(),
});

const PENDING_WATERMARK_PREFIX = "pending:";
export function createPendingWatermarkId(): string {
  return `${PENDING_WATERMARK_PREFIX}${crypto.randomUUID()}`;
}
export function isPendingWatermarkId(id: string): boolean {
  return id.startsWith(PENDING_WATERMARK_PREFIX);
}
/** Bump when the IDB payload shape changes. */
const WATERMARKS_CATALOG_VERSION = 2;
type WatermarkMutation =
  | {
      type: "created";
      orgSlug: string;
      item: WatermarkPreset;
    }
  | {
      type: "updated";
      orgSlug: string;
      item: WatermarkPreset;
    }
  | {
      type: "deleted";
      orgSlug: string;
      id: string;
    }
  | {
      type: "deletedMany";
      orgSlug: string;
      ids: string[];
    };
type WatermarksCachePayload = {
  watermarkConfigs: WatermarkPreset[];
  total: number;
};
type WriteOptions = {
  revalidate?: boolean | undefined;
  organizationId?: string | undefined;
};
type WatermarkFields = Partial<WatermarkPreset> & {
  id: string;
  name: string;
};
function meta(current: Watermarks | undefined) {
  return {
    etag: current?.etag ?? null,
    localRevision: current?.localRevision,
    lastSyncedAt: current?.lastSyncedAt,
  };
}
function applyMutation(
  current: Watermarks | undefined,
  message: WatermarkMutation,
): Watermarks {
  const watermarkConfigs = current?.watermarkConfigs ?? [];
  const catalogMeta = meta(current);
  if (message.type === "created") {
    if (
      watermarkConfigs.some(
        (watermarkConfig) => watermarkConfig.id === message.item.id,
      )
    ) {
      return {
        watermarkConfigs,
        total: watermarkConfigs.length,
        ...catalogMeta,
      };
    }
    const next = [message.item, ...watermarkConfigs];
    return { watermarkConfigs: next, total: next.length, ...catalogMeta };
  }
  if (message.type === "updated") {
    const next = watermarkConfigs.map((watermarkConfig) =>
      watermarkConfig.id === message.item.id
        ? { ...watermarkConfig, ...message.item }
        : watermarkConfig,
    );
    return { watermarkConfigs: next, total: next.length, ...catalogMeta };
  }
  if (message.type === "deletedMany") {
    const remove = new Set(message.ids);
    const next = watermarkConfigs.filter(
      (watermarkConfig) => !remove.has(watermarkConfig.id),
    );
    return { watermarkConfigs: next, total: next.length, ...catalogMeta };
  }
  const next = watermarkConfigs.filter(
    (watermarkConfig) => watermarkConfig.id !== message.id,
  );
  return { watermarkConfigs: next, total: next.length, ...catalogMeta };
}
const watermarksIdb = new CatalogIdbCache<WatermarksCachePayload>({
  family: "catalog-watermarks",
  schemaVersion: WATERMARKS_CATALOG_VERSION,
});
export const watermarksCatalogStore = new OrgCatalogStore<
  Watermarks,
  WatermarkMutation,
  WatermarksCachePayload
>({
  name: "watermarks",
  channelName: "hvelv-watermarks",
  buildKey: (orgSlug, organizationId) =>
    orgDataKey("/api/v1/watermark-configs", orgSlug, organizationId) ??
    `/api/v1/watermark-configs?slug=${encodeURIComponent(orgSlug)}`,
  idb: watermarksIdb,
  toList: (payload, etag) => ({
    watermarkConfigs: payload.watermarkConfigs,
    total: payload.total,
    etag,
  }),
  toPayload: (list) => ({
    watermarkConfigs: list.watermarkConfigs,
    total: list.total,
  }),
  applyMessage: applyMutation,
  parseResponse: (json) => {
    const inner =
      json !== null && typeof json === "object" && "data" in json
        ? json.data
        : json;
    const parsed = watermarksResponseSchema.safeParse(inner);
    if (!parsed.success) {
      throw new Error("Invalid API response");
    }
    return {
      watermarkConfigs: parsed.data.watermarkConfigs.map((preset) => ({
        ...preset,
        image: preset.image ?? undefined,
        fontFamily: preset.fontFamily ?? undefined,
        applyOn: preset.applyOn ?? undefined,
      })),
      total: parsed.data.total,
    };
  },
});
registerCatalogStore(watermarksCatalogStore);
function toIso(value: Date | string | undefined, fallback: string): string {
  if (value == null) return fallback;
  return typeof value === "string" ? value : value.toISOString();
}
function toWatermarkPreset(
  fields: WatermarkFields,
  previous?: WatermarkPreset,
): WatermarkPreset {
  const now = new Date().toISOString();
  return {
    id: fields.id,
    name: fields.name,
    text: fields.text ?? previous?.text ?? "",
    image: fields.image ?? previous?.image,
    isTiled: fields.isTiled ?? previous?.isTiled ?? false,
    position: fields.position ?? previous?.position ?? "center",
    rotation: fields.rotation ?? previous?.rotation ?? 45,
    color: fields.color ?? previous?.color ?? "#000000",
    fontSize: fields.fontSize ?? previous?.fontSize ?? 12,
    opacity: fields.opacity ?? previous?.opacity ?? 0.5,
    fontFamily: fields.fontFamily ?? previous?.fontFamily,
    applyOn: fields.applyOn ?? previous?.applyOn,
    linkCount: fields.linkCount ?? previous?.linkCount ?? 0,
    createdAt: toIso(fields.createdAt ?? previous?.createdAt, now),
    updatedAt: toIso(fields.updatedAt, now),
  };
}
export async function applyCreatedWatermark(
  orgSlug: string,
  fields: WatermarkFields,
  options?: WriteOptions,
): Promise<WatermarkPreset> {
  const item = toWatermarkPreset(fields);
  await watermarksCatalogStore.writeThrough(
    orgSlug,
    (current) => applyMutation(current, { type: "created", orgSlug, item }),
    { type: "created", orgSlug, item },
    options,
  );
  return item;
}
/** One write for all rows - bulk-delete rollback. */
export async function applyCreatedWatermarks(
  orgSlug: string,
  items: WatermarkPreset[],
  options?: WriteOptions,
): Promise<void> {
  if (items.length === 0) return;
  if (items.length === 1) {
    await applyCreatedWatermark(orgSlug, defined(items[0]), options);
    return;
  }
  await watermarksCatalogStore.writeThrough(
    orgSlug,
    (current) => {
      let next = current;
      for (const item of items) {
        next = applyMutation(next, { type: "created", orgSlug, item });
      }
      return next as Watermarks;
    },
    undefined,
    options,
  );
  watermarksCatalogStore.publishMany(
    items.map((item) => ({ type: "created" as const, orgSlug, item })),
  );
}
export async function applyUpdatedWatermark(
  orgSlug: string,
  fields: WatermarkFields,
  previous?: WatermarkPreset,
  options?: WriteOptions,
): Promise<WatermarkPreset> {
  const item = toWatermarkPreset(fields, previous);
  await watermarksCatalogStore.writeThrough(
    orgSlug,
    (current) => applyMutation(current, { type: "updated", orgSlug, item }),
    { type: "updated", orgSlug, item },
    options,
  );
  return item;
}
export async function applyDeletedWatermark(
  orgSlug: string,
  id: string,
  options?: WriteOptions,
): Promise<void> {
  await watermarksCatalogStore.writeThrough(
    orgSlug,
    (current) => applyMutation(current, { type: "deleted", orgSlug, id }),
    { type: "deleted", orgSlug, id },
    options,
  );
}
export async function reconcilePendingWatermark(
  orgSlug: string,
  pendingId: string,
  fields: WatermarkFields,
  options?: WriteOptions,
): Promise<WatermarkPreset> {
  const item = toWatermarkPreset(fields);
  await watermarksCatalogStore.writeThrough(
    orgSlug,
    (current) => {
      const withoutPending = applyMutation(current, {
        type: "deleted",
        orgSlug,
        id: pendingId,
      });
      return applyMutation(withoutPending, {
        type: "created",
        orgSlug,
        item,
      });
    },
    undefined,
    options,
  );
  watermarksCatalogStore.publishMany([
    { type: "deleted", orgSlug, id: pendingId },
    { type: "created", orgSlug, item },
  ]);
  return item;
}
export async function applyDeletedWatermarks(
  orgSlug: string,
  ids: string[],
  options?: WriteOptions,
): Promise<void> {
  if (ids.length === 0) return;
  if (ids.length === 1) {
    await applyDeletedWatermark(orgSlug, defined(ids[0]), options);
    return;
  }
  await watermarksCatalogStore.writeThrough(
    orgSlug,
    (current) => applyMutation(current, { type: "deletedMany", orgSlug, ids }),
    { type: "deletedMany", orgSlug, ids },
    options,
  );
}
