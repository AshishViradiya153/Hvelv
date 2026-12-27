import "server-only";

import { isUuid } from "@/lib/utils/isUuid";

/** Tags drive badge counts only; raw input keeps a valid subset so callers fail closed. */
export function treeBadgeTagIds(
  tagIds?: readonly string[] | null,
): string[] | undefined {
  const raw = (tagIds ?? [])
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  if (raw.length === 0) return undefined;
  return raw.filter(isUuid);
}
