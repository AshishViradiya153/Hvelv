"use client";

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { createTag, deleteTag, updateTag } from "@/lib/actions/tag";
import { catalogWriteOptions, PendingCreateRegistry } from "@/lib/local-first";
import { invalidateOrgUrls } from "@/lib/query/invalidation";

import {
  applyCreatedTag,
  applyCreatedTags,
  applyDeletedTag,
  applyDeletedTags,
  applyUpdatedTag,
  createPendingTagId,
  isPendingTagId,
  reconcilePendingTag,
  tagsCatalogStore,
  type Tag,
} from "./tagsCatalog";

export type TagInput = {
  name: string;
  color?: string | null | undefined;
};

const tagMessages = {
  createFailed: msg`Failed to create tag`,
  updateFailed: msg`Failed to update tag`,
  deleteFailed: msg`Failed to delete tag`,
  createPending: msg`Tag is still being created. Try again in a moment.`,
  deletedBeforeSync: msg`Tag was deleted before sync completed`,
} as const;

/** Failure whose fallback stays a descriptor so callers can translate it. */
export type TagCatalogMutation<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      message?: MessageDescriptor | undefined;
      cancelled?: boolean | undefined;
    };

function tagFail(
  error: string | undefined,
  fallback: MessageDescriptor,
  cancelled = false,
): TagCatalogMutation<never> {
  return {
    ok: false,
    error: error || fallback.message || fallback.id,
    message: error ? undefined : fallback,
    cancelled,
  };
}

async function guardTagSync<T>(
  sync: Promise<TagCatalogMutation<T>>,
  fallback: MessageDescriptor,
): Promise<TagCatalogMutation<T>> {
  try {
    return await sync;
  } catch (error) {
    return tagFail(
      error instanceof Error ? error.message : String(error),
      fallback,
    );
  }
}

function reconcile(orgSlug: string, organizationId?: string): void {
  tagsCatalogStore.scheduleReconcile(orgSlug, undefined, organizationId);
}

function buildOptimisticTag(input: TagInput, id: string): Tag {
  const now = new Date().toISOString();
  return {
    id,
    name: input.name,
    color: input.color ?? null,
    createdAt: now,
    updatedAt: now,
    _count: { links: 0 },
  };
}

/** Pending ids deleted locally while create was in flight. */
const pendingCreates = new PendingCreateRegistry();

async function confirmCreate(
  orgSlug: string,
  pendingId: string,
  organizationId: string,
  input: TagInput,
): Promise<TagCatalogMutation<Tag>> {
  let result;
  try {
    result = await createTag({
      name: input.name,
      color: input.color ?? undefined,
      organizationId,
    });
  } catch (error) {
    pendingCreates.takeAbandoned(pendingId);
    await applyDeletedTag(
      orgSlug,
      pendingId,
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    throw error;
  }

  if (pendingCreates.takeAbandoned(pendingId)) {
    if (result.success) {
      await deleteTag({ tagId: result.data.id, organizationId }).catch(
        (error: unknown) => {
          console.error("[tags] Failed to delete abandoned tag:", error);
        },
      );
    }
    reconcile(orgSlug, organizationId);
    return tagFail(undefined, tagMessages.deletedBeforeSync, true);
  }

  if (result.success) {
    const confirmed = await reconcilePendingTag(
      orgSlug,
      pendingId,
      result.data,
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    return { ok: true, data: confirmed };
  }

  await applyDeletedTag(
    orgSlug,
    pendingId,
    catalogWriteOptions(organizationId),
  );
  reconcile(orgSlug, organizationId);
  return tagFail(result.error, tagMessages.createFailed);
}

export async function createTagOptimistic(
  orgSlug: string,
  organizationId: string,
  input: TagInput,
): Promise<{ tag: Tag; sync: Promise<TagCatalogMutation<Tag>> }> {
  tagsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  const pendingId = createPendingTagId();
  const tag = buildOptimisticTag(input, pendingId);

  await applyCreatedTag(orgSlug, tag, catalogWriteOptions(organizationId));

  return {
    tag,
    sync: guardTagSync(
      confirmCreate(orgSlug, pendingId, organizationId, input),
      tagMessages.createFailed,
    ),
  };
}

export async function applyImportedTags(
  orgSlug: string,
  organizationId: string,
  created: readonly {
    id: string;
    name: string;
    color?: string | null | undefined;
  }[],
): Promise<void> {
  if (created.length === 0) return;
  tagsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  await applyCreatedTags(
    orgSlug,
    created.map((tag) =>
      buildOptimisticTag({ name: tag.name, color: tag.color ?? null }, tag.id),
    ),
    catalogWriteOptions(organizationId),
  );
  reconcile(orgSlug, organizationId);
}

export async function createTagForAssign(
  orgSlug: string,
  organizationId: string,
  input: TagInput,
): Promise<TagCatalogMutation<Tag>> {
  const { sync } = await createTagOptimistic(orgSlug, organizationId, input);
  return sync;
}

export async function updateTagOptimistic(
  orgSlug: string,
  organizationId: string,
  tagId: string,
  input: TagInput,
  previous: Tag,
): Promise<{ tag: Tag; sync: Promise<TagCatalogMutation<Tag>> }> {
  tagsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  if (isPendingTagId(tagId)) {
    return {
      tag: previous,
      sync: Promise.resolve(tagFail(undefined, tagMessages.createPending)),
    };
  }

  const optimistic: Tag = {
    ...previous,
    name: input.name,
    color: input.color ?? null,
    updatedAt: new Date().toISOString(),
  };

  await applyUpdatedTag(
    orgSlug,
    optimistic,
    previous,
    catalogWriteOptions(organizationId),
  );

  const sync = (async (): Promise<TagCatalogMutation<Tag>> => {
    let result;
    try {
      result = await updateTag({
        tagId,
        name: input.name,
        color: input.color === undefined ? undefined : input.color,
        organizationId,
      });
    } catch {
      await applyUpdatedTag(
        orgSlug,
        previous,
        optimistic,
        catalogWriteOptions(organizationId),
      );
      reconcile(orgSlug, organizationId);
      return tagFail(undefined, tagMessages.updateFailed);
    }

    if (result.success) {
      const server = {
        ...optimistic,
        ...result.data,
        color: result.data.color ?? null,
      };
      await applyUpdatedTag(
        orgSlug,
        server,
        optimistic,
        catalogWriteOptions(organizationId),
      );
      reconcile(orgSlug, organizationId);
      return { ok: true, data: server };
    }

    await applyUpdatedTag(
      orgSlug,
      previous,
      optimistic,
      catalogWriteOptions(organizationId),
    );
    reconcile(orgSlug, organizationId);
    return tagFail(result.error, tagMessages.updateFailed);
  })();

  return {
    tag: optimistic,
    sync: guardTagSync(sync, tagMessages.updateFailed),
  };
}

/** Cached rows and preset/contact forms keep a phantom UUID chip without this. */
function invalidateTagConsumers(orgSlug: string): Promise<void> {
  return invalidateOrgUrls(
    [
      "/api/v1/content",
      "/api/v1/links",
      "/api/v1/documents",
      "/api/v1/datarooms",
      "/api/v1/folders",
      "/api/v1/viewers",
      "/api/v1/contacts",
      "/api/v1/groups",
      "/api/v1/link-presets",
    ],
    orgSlug,
  );
}

export async function deleteTagOptimistic(
  orgSlug: string,
  organizationId: string,
  tag: Tag,
): Promise<{ sync: Promise<TagCatalogMutation<void>> }> {
  tagsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  if (isPendingTagId(tag.id)) {
    pendingCreates.abandon(tag.id);
    await applyDeletedTag(orgSlug, tag.id, catalogWriteOptions(organizationId));
    reconcile(orgSlug, organizationId);
    return { sync: Promise.resolve({ ok: true, data: undefined }) };
  }

  await applyDeletedTag(orgSlug, tag.id, catalogWriteOptions(organizationId));

  const sync = (async (): Promise<TagCatalogMutation<void>> => {
    let result;
    try {
      result = await deleteTag({ tagId: tag.id, organizationId });
    } catch {
      await applyCreatedTag(orgSlug, tag, catalogWriteOptions(organizationId));
      reconcile(orgSlug, organizationId);
      return tagFail(undefined, tagMessages.deleteFailed);
    }

    if (result.success) {
      reconcile(orgSlug, organizationId);
      await invalidateTagConsumers(orgSlug);
      return { ok: true, data: undefined };
    }

    await applyCreatedTag(orgSlug, tag, catalogWriteOptions(organizationId));
    reconcile(orgSlug, organizationId);
    return tagFail(result.error, tagMessages.deleteFailed);
  })();

  return {
    sync: guardTagSync(sync, tagMessages.deleteFailed),
  };
}

export async function deleteTagsOptimistic(
  orgSlug: string,
  organizationId: string,
  tags: Tag[],
): Promise<{ ok: boolean; failedCount: number; deletedIds: string[] }> {
  if (tags.length === 0) return { ok: true, failedCount: 0, deletedIds: [] };

  tagsCatalogStore.rememberOrganizationId(orgSlug, organizationId);
  const confirmed = tags.filter((t) => !isPendingTagId(t.id));
  const pendingIds = tags.filter((t) => isPendingTagId(t.id)).map((t) => t.id);
  for (const tagId of pendingIds) {
    pendingCreates.abandon(tagId);
  }

  await applyDeletedTags(
    orgSlug,
    tags.map((t) => t.id),
    catalogWriteOptions(organizationId),
  );

  if (confirmed.length === 0) {
    reconcile(orgSlug, organizationId);
    return { ok: true, failedCount: 0, deletedIds: pendingIds };
  }

  // Bounded concurrency: a huge bulk selection must not fire one delete
  // action per tag simultaneously. Settled per chunk so one rejection
  // doesn't abandon the rest.
  const DELETE_CONCURRENCY = 8;
  const failed: Tag[] = [];
  for (let i = 0; i < confirmed.length; i += DELETE_CONCURRENCY) {
    const chunk = confirmed.slice(i, i + DELETE_CONCURRENCY);
    const settled = await Promise.allSettled(
      chunk.map((tag) => deleteTag({ tagId: tag.id, organizationId })),
    );
    settled.forEach((outcome, index) => {
      const tag = chunk[index];
      if (!tag) return;
      if (outcome.status !== "fulfilled" || !outcome.value.success) {
        failed.push(tag);
      }
    });
  }
  if (failed.length > 0) {
    await applyCreatedTags(
      orgSlug,
      failed,
      catalogWriteOptions(organizationId),
    );
  }

  const failedIds = new Set(failed.map((t) => t.id));
  const deletedIds = [
    ...pendingIds,
    ...confirmed.filter((t) => !failedIds.has(t.id)).map((t) => t.id),
  ];

  reconcile(orgSlug, organizationId);
  if (deletedIds.length > 0) {
    await invalidateTagConsumers(orgSlug);
  }
  return {
    ok: failed.length === 0,
    failedCount: failed.length,
    deletedIds,
  };
}
