export function sectionOnLink(
  itemSectionId: string | null | undefined,
  attachedSectionIds: readonly string[] | null | undefined,
): boolean {
  if (!itemSectionId || !attachedSectionIds?.length) return false;
  return attachedSectionIds.includes(itemSectionId);
}

export function normalizeSectionIds(
  ids: readonly string[] | null | undefined,
): string[] {
  if (!ids?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = typeof raw === "string" ? raw.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
