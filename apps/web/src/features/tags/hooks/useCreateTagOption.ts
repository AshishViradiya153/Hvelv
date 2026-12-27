"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { usePlanResourceGate } from "@/features/billing";
import { useOrgIdentity } from "@/features/organization";
import { createTagForAssign } from "@/features/tags/client";
import useTags from "@/features/tags/hooks/useTags";
import { TAG_COLORS } from "@/lib/constants/tagColors";
import { createFailed } from "@/lib/errors";

import { toTagOptions, type TagOption } from "./useTagOptions";

export function useCreateTagOption(
  organizationSlug: string,
  organizationId: string,
) {
  const { t } = useLingui();
  const {
    tags,
    total: tagsTotal,
    isPending: tagsIsPending,
    isFetching: tagsIsFetching,
    error: tagsError,
    hasOrgKey: tagsHasOrgKey,
  } = useTags({
    organizationSlug,
    organizationId,
  });
  const tagOptions = useMemo(() => toTagOptions(tags), [tags]);

  const getRandomColor = useCallback(() => {
    const randomIndex = Math.floor(Math.random() * TAG_COLORS.length);
    return TAG_COLORS[randomIndex]?.value ?? TAG_COLORS[0].value;
  }, []);

  const { atCapacity, dataReady, showLimit, LimitDialog } = usePlanResourceGate(
    {
      organizationSlug,
      resource: "tags",
      count: tagsTotal,
      countIsPending: tagsIsPending,
    },
  );

  const handleCreateTag = useCallback(
    async (name: string): Promise<TagOption | null> => {
      if (!dataReady || !organizationId) return null;
      if (atCapacity) {
        showLimit();
        return null;
      }

      try {
        const result = await createTagForAssign(
          organizationSlug,
          organizationId,
          {
            name,
            color: getRandomColor(),
          },
        );
        if (result.ok) {
          toast.success(t`Tag created`);
          return {
            id: result.data.id,
            name: result.data.name,
            color: result.data.color || null,
          };
        }
        if (!result.cancelled) {
          toast.error(
            result.message
              ? t(result.message)
              : result.error || t(createFailed("tag")),
          );
        }
        return null;
      } catch {
        toast.error(t(createFailed("tag")));
        return null;
      }
    },
    [
      atCapacity,
      dataReady,
      getRandomColor,
      organizationId,
      organizationSlug,
      showLimit,
      t,
    ],
  );

  // Inline tag creation requires defaults:manage server-side; hide the
  // affordance entirely for roles that would only hit a denial toast.
  const { can } = useOrgIdentity();
  const canCreateTag = can("admin");

  return {
    tagOptions,
    handleCreateTag: canCreateTag ? handleCreateTag : undefined,
    LimitDialog,
    tagsIsPending,
    tagsIsFetching,
    // A failed catalog reads as empty options; callers must not treat
    // that as "loaded" and intersect away real assignments.
    tagsHasError: Boolean(tagsError),
    tagsHasOrgKey,
  };
}
