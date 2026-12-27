import type { TagOption } from "@hvelv/ui/components/tagMultiSelect";

export type { Tag } from "./tagsCatalog";
// One definition lives in the UI package (it owns TagMultiSelect); feature
// code re-exports it here so app imports keep their single entry point.
export type { TagOption };

const tagByIdCache = new WeakMap<object, Map<string, TagOption>>();

export function resolveContentDisplayTags(
  tagIds: string[],
  tagOptions: TagOption[],
): TagOption[] {
  if (tagIds.length === 0) {
    return [];
  }
  let byId = tagByIdCache.get(tagOptions);
  if (!byId) {
    byId = new Map(tagOptions.map((tag) => [tag.id, tag]));
    tagByIdCache.set(tagOptions, byId);
  }
  const resolved: TagOption[] = [];
  for (const id of tagIds) {
    const tag = byId.get(id);
    // Catalog lag (pending/error) must not read as lost
    // assignments: show a placeholder chip until the catalog resolves.
    resolved.push(tag ?? { id, name: id, color: "#9ca3af" });
  }
  return resolved;
}

export { isPendingTagId } from "./tagsCatalog";
export { tagsCatalogStore } from "./tagsCatalog";
export {
  applyImportedTags,
  createTagForAssign,
  createTagOptimistic,
  deleteTagOptimistic,
  deleteTagsOptimistic,
  updateTagOptimistic,
} from "./tagCatalogMutations";
