"use client";

import { useMemo } from "react";

import {
  isPendingTagId,
  type Tag,
  type TagOption,
} from "@/features/tags/client";
import useTags from "@/features/tags/hooks/useTags";

export type { TagOption };

export function toTagOptions(tags: Tag[]): TagOption[] {
  const options: TagOption[] = [];
  for (const tag of tags) {
    if (isPendingTagId(tag.id)) continue;
    options.push({
      id: tag.id,
      name: tag.name,
      color: tag.color,
    });
  }
  return options;
}

export function useTagOptions(
  organizationSlug: string,
  organizationId?: string,
): TagOption[] {
  const { tags } = useTags({ organizationSlug, organizationId });

  return useMemo(() => toTagOptions(tags), [tags]);
}
