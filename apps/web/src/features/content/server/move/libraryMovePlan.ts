import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { resolveUniqueName } from "@/lib/utils/collisionName";

export type PlannedMoveName = { id: string; finalName: string };

export type MoveNameDocument = {
  id: string;
  name: string;
  /** Names this document's placements already hold in the target folder. */
  residentNames?: readonly string[] | undefined;
};

export type MoveNamePlan =
  { ok: true; planned: PlannedMoveName[] } | { ok: false; error: string };

/** Sibling-name allocation for a bulk move: a free name stays, a clash gets
 *  the first free `name (n)` variant (nameKeyOf keys, matching the DB
 *  invariant). A document's own resident placement never blocks itself. */
export function planMoveNames(
  documents: readonly MoveNameDocument[],
  existingSiblingNames: readonly string[],
): MoveNamePlan {
  const usedNameKeys = new Set(
    existingSiblingNames.map((name) => nameKeyOf(name)),
  );
  const ownResidentKeys = new Map<string, Set<string>>();
  for (const doc of documents) {
    if (!doc.residentNames || doc.residentNames.length === 0) continue;
    ownResidentKeys.set(doc.id, new Set(doc.residentNames.map(nameKeyOf)));
  }
  const planned: PlannedMoveName[] = [];
  for (const doc of documents) {
    const own = ownResidentKeys.get(doc.id);
    const finalName = resolveUniqueName(doc.name, (candidate) => {
      const key = nameKeyOf(candidate);
      return usedNameKeys.has(key) && !own?.has(key);
    });
    if (!finalName) {
      return {
        ok: false,
        error: `Too many documents with similar names: ${doc.name}`,
      };
    }
    usedNameKeys.add(nameKeyOf(finalName));
    planned.push({ id: doc.id, finalName });
  }
  return { ok: true, planned };
}
