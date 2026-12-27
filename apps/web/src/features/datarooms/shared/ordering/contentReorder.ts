import {
  hasContentFilters,
  isDefaultListSort,
  type ListOptions,
} from "@/features/content";
import type { ContentNodeRow } from "@/features/content/server";
import type { ContentFilter } from "@/lib/constants";

export function sameListItems<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function moveItemAtIndex<T>(
  items: readonly T[],
  from: number,
  to: number,
): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  ) {
    return items.slice();
  }
  const next = items.slice();
  const [moved] = next.splice(from, 1);
  if (!moved) return items.slice();
  next.splice(to, 0, moved);
  return next;
}

export function contentNodeOrderKey(items: readonly ContentNodeRow[]): string {
  return items.map((item) => item.nodeId).join("\0");
}

export function renumberContentIndexes(
  items: readonly ContentNodeRow[],
): ContentNodeRow[] {
  let n = 1;
  return items.map((item) => {
    if (item.kind === "section") {
      return item.indexNumber == null ? item : { ...item, indexNumber: null };
    }
    const next = n++;
    return item.indexNumber === next ? item : { ...item, indexNumber: next };
  });
}

export function canManualReorder(params: {
  isDataroom: boolean;
  activeFilter: ContentFilter;
  listParams: ListOptions;
  tagIds?: string[] | undefined;
  readOnly?: boolean | undefined;
}): boolean {
  if (!params.isDataroom || params.activeFilter !== "organization") {
    return false;
  }
  if (params.readOnly) return false;
  if (params.tagIds?.length) return false;
  if (!isDefaultListSort(params.listParams.contentSort, "dataroom")) {
    return false;
  }
  if (hasContentFilters(params.listParams, { tagIds: params.tagIds })) {
    return false;
  }
  return true;
}
