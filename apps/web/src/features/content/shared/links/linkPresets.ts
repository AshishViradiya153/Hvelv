import { MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

export const PRESET_PAGE_KEY = "presetPage";
export const PRESET_PER_PAGE_KEY = "presetPerPage";
export const PRESET_SORT_KEY = "presetSort";
export const PRESET_NAME_KEY = "name";

export const PRESET_DEFAULT_PER_PAGE = 10;
const PRESET_MAX_PER_PAGE = MAX_PER_PAGE;

export type PresetSortId = "name" | "isDefault" | "createdAt";

export function clampPresetPerPage(perPage: number | undefined): number {
  return clampListPerPage(perPage, {
    defaultPerPage: PRESET_DEFAULT_PER_PAGE,
    maxPerPage: PRESET_MAX_PER_PAGE,
  });
}
