"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useQueryState } from "nuqs";

import { flushNuqsUpdates, tagIdsParser } from "@/features/content";
import { useOptionalOrgIdentity } from "@/features/organization";
import { getExistingTagIds } from "@/lib/actions/tag";

import useTags from "./useTags";

/** `tagId` URL param via nuqs so tag changes batch with other table filters. */
export function useTagFilterNavigation() {
  const [tagIds, setTagIds] = useQueryState("tagId", tagIdsParser);

  // Repeated URL keys can repeat an id: dedupe before rendering chips or
  // building React keys.
  const selectedTagIds = useMemo(
    () => [...new Set((tagIds ?? []).filter(Boolean))],
    [tagIds],
  );

  const toggleTagFilter = useCallback(
    (id: string) => {
      void setTagIds((current) => {
        const list = [...new Set((current ?? []).filter(Boolean))];
        return list.includes(id)
          ? list.filter((item) => item !== id)
          : [...list, id];
      });
    },
    [setTagIds],
  );

  const replaceTagIds = useCallback(
    (ids: string[]) => {
      flushNuqsUpdates(setTagIds(ids.length === 0 ? null : ids));
    },
    [setTagIds],
  );

  const clearTagFilter = useCallback(() => {
    flushNuqsUpdates(setTagIds(null));
  }, [setTagIds]);

  // Cross-tab/session deletes leave dead ids in the URL (same-tab deletes
  // prune at the call site): once the catalog is authoritatively loaded,
  // drop ids it no longer contains instead of filtering to empty forever.
  const identity = useOptionalOrgIdentity();
  const {
    isPending: tagsIsPending,
    isFetching: tagsIsFetching,
    error: tagsError,
    hasOrgKey,
  } = useTags({
    organizationSlug: identity?.slug ?? "",
    organizationId: identity?.organizationId ?? "",
    enabled: Boolean(identity),
  });
  useEffect(() => {
    let cancelled = false;
    const run = async (): Promise<void> => {
      if (
        !hasOrgKey ||
        tagsIsPending ||
        tagsIsFetching ||
        tagsError ||
        selectedTagIds.length === 0
      ) {
        return;
      }
      const prune = (live: Set<string>): void => {
        const pruned = selectedTagIds.filter((id) => live.has(id));
        if (pruned.length !== selectedTagIds.length) replaceTagIds(pruned);
      };
      const result = await getExistingTagIds({
        organizationId: identity?.organizationId ?? "",
        tagIds: selectedTagIds,
      });
      if (!cancelled && result.success) prune(new Set(result.data.tagIds));
    };
    void run().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [
    hasOrgKey,
    tagsIsPending,
    tagsIsFetching,
    tagsError,
    identity?.organizationId,
    selectedTagIds,
    replaceTagIds,
  ]);

  return { selectedTagIds, toggleTagFilter, replaceTagIds, clearTagFilter };
}
