"use client";

import {
  tagsCatalogPayloadSchema,
  type TagListRow,
} from "@hvelv/shared/api/schemas/tags";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { defined } from "@/lib/defined";
import {
  CatalogIdbCache,
  OrgCatalogStore,
  registerCatalogStore,
} from "@/lib/local-first";

export type Tag = TagListRow;
export interface Tags {
  tags: Tag[];
  total: number;
  etag: string | null;
  localRevision?: number | undefined;
  lastSyncedAt?: number | null | undefined;
}

const PENDING_TAG_PREFIX = "pending:";
export function createPendingTagId(): string {
  return `${PENDING_TAG_PREFIX}${crypto.randomUUID()}`;
}
export function isPendingTagId(tagId: string): boolean {
  return tagId.startsWith(PENDING_TAG_PREFIX);
}
const TAGS_CATALOG_SCHEMA_VERSION = 3;
type TagMutation =
  | {
      type: "created";
      orgSlug: string;
      tag: Tag;
    }
  | {
      type: "updated";
      orgSlug: string;
      tag: Tag;
    }
  | {
      type: "deleted";
      orgSlug: string;
      tagId: string;
    }
  | {
      type: "deletedMany";
      orgSlug: string;
      tagIds: string[];
    };
type TagsCachePayload = {
  tags: Tag[];
  total: number;
};
type WriteOptions = {
  revalidate?: boolean | undefined;
  organizationId?: string | undefined;
};
type TagFields = {
  id: string;
  name: string;
  color?: string | null | undefined;
  createdAt?: Date | string | undefined;
  updatedAt?: Date | string | undefined;
  _count?:
    | {
        links: number;
      }
    | undefined;
};
function meta(current: Tags | undefined) {
  return {
    etag: current?.etag ?? null,
    localRevision: current?.localRevision,
    lastSyncedAt: current?.lastSyncedAt,
  };
}
function applyMutation(current: Tags | undefined, message: TagMutation): Tags {
  const tags = current?.tags ?? [];
  const m = meta(current);
  // Preserve the server's total and adjust by rows actually added/removed.
  const serverTotal = current?.total;
  if (message.type === "created") {
    if (tags.some((t) => t.id === message.tag.id)) {
      return { tags, total: serverTotal ?? tags.length, ...m };
    }
    const next = [message.tag, ...tags];
    return {
      tags: next,
      total: serverTotal !== undefined ? serverTotal + 1 : next.length,
      ...m,
    };
  }
  if (message.type === "updated") {
    const next = tags.map((t) =>
      t.id === message.tag.id ? { ...t, ...message.tag } : t,
    );
    return { tags: next, total: serverTotal ?? next.length, ...m };
  }
  if (message.type === "deletedMany") {
    const remove = new Set(message.tagIds);
    const next = tags.filter((t) => !remove.has(t.id));
    const removed = tags.length - next.length;
    return {
      tags: next,
      total:
        serverTotal !== undefined
          ? Math.max(0, serverTotal - removed)
          : next.length,
      ...m,
    };
  }
  const present = tags.some((t) => t.id === message.tagId);
  const next = tags.filter((t) => t.id !== message.tagId);
  return {
    tags: next,
    total:
      serverTotal !== undefined
        ? Math.max(0, serverTotal - (present ? 1 : 0))
        : next.length,
    ...m,
  };
}
const tagsIdb = new CatalogIdbCache<TagsCachePayload>({
  family: "catalog-tags",
  schemaVersion: TAGS_CATALOG_SCHEMA_VERSION,
});
export const tagsCatalogStore = new OrgCatalogStore<
  Tags,
  TagMutation,
  TagsCachePayload
>({
  name: "tags",
  channelName: "hvelv-tags",
  buildKey: (orgSlug, organizationId) =>
    orgDataKey("/api/v1/tags", orgSlug, organizationId) ??
    `/api/v1/tags?slug=${encodeURIComponent(orgSlug)}`,
  idb: tagsIdb,
  toList: (payload, etag) => ({
    tags: payload.tags,
    total: payload.total,
    etag,
  }),
  toPayload: (list) => ({
    tags: list.tags,
    total: list.total,
  }),
  applyMessage: applyMutation,
  parseResponse: (json) => {
    const inner =
      json !== null && typeof json === "object" && "data" in json
        ? json.data
        : json;
    const parsed = tagsCatalogPayloadSchema.safeParse(inner);
    if (!parsed.success) {
      throw new Error("Invalid API response");
    }
    return {
      tags: parsed.data.tags,
      total: parsed.data.total,
    };
  },
});
registerCatalogStore(tagsCatalogStore);
function toTag(fields: TagFields, previous?: Tag): Tag {
  const now = new Date().toISOString();
  return {
    id: fields.id,
    name: fields.name,
    color: fields.color ?? null,
    createdAt: fields.createdAt ?? previous?.createdAt ?? now,
    updatedAt: fields.updatedAt ?? now,
    _count: fields._count ?? previous?._count ?? { links: 0 },
  };
}
export async function applyCreatedTag(
  orgSlug: string,
  fields: TagFields,
  options?: WriteOptions,
): Promise<Tag> {
  const tag = toTag(fields);
  await tagsCatalogStore.writeThrough(
    orgSlug,
    (current) => applyMutation(current, { type: "created", orgSlug, tag }),
    { type: "created", orgSlug, tag },
    options,
  );
  return tag;
}
export async function applyCreatedTags(
  orgSlug: string,
  tags: Tag[],
  options?: WriteOptions,
): Promise<void> {
  if (tags.length === 0) return;
  if (tags.length === 1) {
    await applyCreatedTag(orgSlug, defined(tags[0]), options);
    return;
  }
  await tagsCatalogStore.writeThrough(
    orgSlug,
    (current) => {
      const existing = current?.tags ?? [];
      const existingIds = new Set(existing.map((t) => t.id));
      const fresh = tags.filter((tag) => !existingIds.has(tag.id));
      if (fresh.length === 0) return current as Tags;
      // Sequential prepends land reversed; preserve that order in one pass.
      const next = [...fresh.reverse(), ...existing];
      const serverTotal = current?.total;
      return {
        tags: next,
        total:
          serverTotal !== undefined ? serverTotal + fresh.length : next.length,
        ...meta(current),
      };
    },
    undefined,
    options,
  );
  tagsCatalogStore.publishMany(
    tags.map((tag) => ({ type: "created" as const, orgSlug, tag })),
  );
}
export async function applyUpdatedTag(
  orgSlug: string,
  fields: TagFields,
  previous?: Tag,
  options?: WriteOptions,
): Promise<Tag> {
  const tag = toTag(fields, previous);
  await tagsCatalogStore.writeThrough(
    orgSlug,
    (current) => applyMutation(current, { type: "updated", orgSlug, tag }),
    { type: "updated", orgSlug, tag },
    options,
  );
  return tag;
}
export async function applyDeletedTag(
  orgSlug: string,
  tagId: string,
  options?: WriteOptions,
): Promise<void> {
  await tagsCatalogStore.writeThrough(
    orgSlug,
    (current) => applyMutation(current, { type: "deleted", orgSlug, tagId }),
    { type: "deleted", orgSlug, tagId },
    options,
  );
}
export async function reconcilePendingTag(
  orgSlug: string,
  pendingId: string,
  fields: TagFields,
  options?: WriteOptions,
): Promise<Tag> {
  const tag = toTag(fields);
  await tagsCatalogStore.writeThrough(
    orgSlug,
    (current) => {
      const withoutPending = applyMutation(current, {
        type: "deleted",
        orgSlug,
        tagId: pendingId,
      });
      return applyMutation(withoutPending, { type: "created", orgSlug, tag });
    },
    undefined,
    options,
  );
  tagsCatalogStore.publishMany([
    { type: "deleted", orgSlug, tagId: pendingId },
    { type: "created", orgSlug, tag },
  ]);
  return tag;
}
export async function applyDeletedTags(
  orgSlug: string,
  tagIds: string[],
  options?: WriteOptions,
): Promise<void> {
  if (tagIds.length === 0) return;
  if (tagIds.length === 1) {
    await applyDeletedTag(orgSlug, defined(tagIds[0]), options);
    return;
  }
  await tagsCatalogStore.writeThrough(
    orgSlug,
    (current) =>
      applyMutation(current, { type: "deletedMany", orgSlug, tagIds }),
    { type: "deletedMany", orgSlug, tagIds },
    options,
  );
}
