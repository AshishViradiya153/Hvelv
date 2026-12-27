import "server-only";

import { nameKeyOf } from "@/features/content/server";
import { resolveUniqueName, shortNameId } from "@/lib/utils/collisionName";

type BatchNameSlotRow =
  { ok: true; slot: { finalName: string } } | { ok: false; error: string };

/** Dedupe sibling names so one INSERT cannot self-collide (short id on clash). */
export function allocateNameSlots(
  orderedDisplayNames: string[],
  usedLowerNames: Set<string>,
): BatchNameSlotRow[] {
  const out: BatchNameSlotRow[] = [];
  for (const displayName of orderedDisplayNames) {
    const slot = allocateFolderNameSlot(displayName, usedLowerNames);
    if (!slot) {
      out.push({ ok: false, error: "Too many folders with similar names" });
      continue;
    }
    out.push({ ok: true, slot });
  }
  return out;
}

function allocateFolderNameSlot(
  baseDisplayName: string,
  usedLowerNames: Set<string>,
): { finalName: string } | null {
  const finalName = resolveUniqueName(
    baseDisplayName,
    (candidate) => usedLowerNames.has(nameKeyOf(candidate)),
    shortNameId,
  );
  if (!finalName) return null;
  usedLowerNames.add(nameKeyOf(finalName));
  return { finalName };
}
