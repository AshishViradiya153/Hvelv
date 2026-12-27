import {
  resolveUniqueName,
  shortNameId,
  type ShortNameIdGenerator,
} from "@/lib/utils/collisionName";

import { nameKeyOf } from "./nameKey";

export type DedupeMode = "reject" | "auto-rename";

export type DedupeResult =
  | { ok: true; name: string }
  | { ok: false; error: "conflict" | "too_many_similar" };

export function dedupeSiblingName(
  siblingNames: readonly string[],
  desired: string,
  mode: DedupeMode,
  generateId: ShortNameIdGenerator = shortNameId,
): DedupeResult {
  const used = new Set(siblingNames.map(nameKeyOf));
  if (mode === "reject") {
    return used.has(nameKeyOf(desired))
      ? { ok: false, error: "conflict" }
      : { ok: true, name: desired };
  }
  const name = resolveUniqueName(
    desired,
    (candidate) => used.has(nameKeyOf(candidate)),
    generateId,
  );
  return name ? { ok: true, name } : { ok: false, error: "too_many_similar" };
}
