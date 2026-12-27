"use client";

import { MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import { useCatalogTable } from "@/features/content/shared/tables/selection/catalogTable.ts";
import { useWatermarkConfigs } from "@/features/documents";
import type { WatermarkPreset } from "@/features/viewer";

export const WATERMARK_PAGE_KEY = "wmPage";
export const WATERMARK_PER_PAGE_KEY = "wmPerPage";
export const WATERMARK_SORT_KEY = "wmSort";
const WATERMARK_NAME_KEY = "name";

const WATERMARK_DEFAULT_PER_PAGE = 10;
const WATERMARK_MAX_PER_PAGE = MAX_PER_PAGE;

export type WatermarkSortId = "name" | "links" | "createdAt";

function clampWatermarkPerPage(perPage: number | undefined): number {
  return clampListPerPage(perPage, {
    defaultPerPage: WATERMARK_DEFAULT_PER_PAGE,
    maxPerPage: WATERMARK_MAX_PER_PAGE,
  });
}

function compareWatermarks(
  a: WatermarkPreset,
  b: WatermarkPreset,
  sortId: WatermarkSortId,
  desc: boolean,
): number {
  const dir = desc ? -1 : 1;
  if (sortId === "name") {
    return a.name.localeCompare(b.name) * dir;
  }
  if (sortId === "links") {
    const diff = a.linkCount - b.linkCount;
    if (diff !== 0) return diff * dir;
    return a.name.localeCompare(b.name);
  }
  return (
    (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir
  );
}

export function useWatermarkTable(organizationSlug: string, enabled = true) {
  const {
    watermarkConfigs,
    isPending: catalogPending,
    isFetching,
    error,
    refetch,
  } = useWatermarkConfigs({
    organizationSlug,
    enabled,
  });

  const result = useCatalogTable<WatermarkPreset, WatermarkSortId>(
    organizationSlug,
    {
      rows: watermarkConfigs,
      isPending: catalogPending,
      error,
      keys: {
        page: WATERMARK_PAGE_KEY,
        perPage: WATERMARK_PER_PAGE_KEY,
        sort: WATERMARK_SORT_KEY,
        name: WATERMARK_NAME_KEY,
      },
      defaultPerPage: WATERMARK_DEFAULT_PER_PAGE,
      clampPerPage: clampWatermarkPerPage,
      defaultSort: { id: "createdAt", desc: true },
      compare: compareWatermarks,
    },
    enabled,
  );

  return {
    watermarkConfigs: result.rows,
    total: result.total,
    pageCount: result.pageCount,
    perPage: result.perPage,
    isPending: result.isPending,
    isFetching: enabled && Boolean(organizationSlug) && isFetching,
    error: result.error,
    refetch,
  };
}
