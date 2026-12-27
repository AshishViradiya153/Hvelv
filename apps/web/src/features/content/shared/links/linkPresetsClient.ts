"use client";

import {
  clampPresetPerPage,
  PRESET_DEFAULT_PER_PAGE,
  PRESET_NAME_KEY,
  PRESET_PAGE_KEY,
  PRESET_PER_PAGE_KEY,
  PRESET_SORT_KEY,
  type PresetSortId,
} from "@/features/content/shared/links/linkPresets.ts";
import { useCatalogTable } from "@/features/content/shared/tables/selection/catalogTable.ts";
import { useLinkPresets } from "@/features/links";
import type { LinkPresetFromPresets as LinkPreset } from "@/features/sharing";

function comparePresets(
  a: LinkPreset,
  b: LinkPreset,
  sortId: PresetSortId,
  desc: boolean,
): number {
  const dir = desc ? -1 : 1;
  if (sortId === "name") {
    return a.name.localeCompare(b.name) * dir;
  }
  if (sortId === "isDefault") {
    if (a.isDefault === b.isDefault) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    const aVal = a.isDefault ? 1 : 0;
    const bVal = b.isDefault ? 1 : 0;
    return (aVal - bVal) * dir;
  }
  return (
    (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir
  );
}

export function usePresetTable(
  organizationSlug: string,
  enabled = true,
  organizationId?: string,
) {
  const { linkPresets, isPending, isFetching, error, refetch } = useLinkPresets(
    {
      organizationSlug,
      organizationId,
      enabled,
    },
  );

  const result = useCatalogTable<LinkPreset, PresetSortId>(
    organizationSlug,
    {
      rows: linkPresets,
      isPending,
      error,
      keys: {
        page: PRESET_PAGE_KEY,
        perPage: PRESET_PER_PAGE_KEY,
        sort: PRESET_SORT_KEY,
        name: PRESET_NAME_KEY,
      },
      defaultPerPage: PRESET_DEFAULT_PER_PAGE,
      clampPerPage: clampPresetPerPage,
      defaultSort: { id: "createdAt", desc: true },
      compare: comparePresets,
    },
    enabled,
  );

  return {
    linkPresets: result.rows,
    total: result.total,
    pageCount: result.pageCount,
    perPage: result.perPage,
    isPending: result.isPending,
    isFetching: enabled && Boolean(organizationSlug) && isFetching,
    error: result.error,
    refetch,
  };
}
