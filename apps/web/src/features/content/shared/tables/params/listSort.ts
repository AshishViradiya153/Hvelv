import { defined } from "@/lib/defined";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

export type ListSortScope = "library" | "personal" | "dataroom";
/** Library list default: newest placement first. */
export const DEFAULT_LIBRARY_LIST_SORT = [
  { id: "createdAt", desc: true },
] as const;
/** Room list default: fractional position (manual order). */
export const DEFAULT_ROOM_LIST_SORT = [
  { id: "position", desc: false },
] as const;
export function defaultListSortFor(scope: ListSortScope) {
  return scope === "dataroom"
    ? DEFAULT_ROOM_LIST_SORT
    : DEFAULT_LIBRARY_LIST_SORT;
}
export function isDefaultListSort(
  sort: string | undefined,
  scope: ListSortScope = "library",
): boolean {
  if (!sort?.trim()) return true;
  const parsed = tryParseColumnSortParam(sort);
  if (!parsed || parsed.length === 0) return true;
  if (parsed.length !== 1) return false;
  const item = defined(parsed[0]);
  if (scope === "dataroom") {
    return item.id === "position" && !item.desc;
  }
  return item.id === "createdAt" && item.desc;
}
