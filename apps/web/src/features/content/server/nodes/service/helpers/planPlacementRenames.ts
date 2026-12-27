import { ApiError } from "@/lib/api/errors";

import type { NodeScope } from "../../ordering";
import { scopeRowKey } from "./batchLookups";
import { nameKeyOf } from "./naming/nameKey";
import { NodeNameConflictError } from "./naming/nodeNameConflictError";

export interface PlacementRenameEntry {
  placementId: string;
  currentName: string;
  parentId: string | null;
  finalName: string;
}

export interface PlacementRename {
  placementId: string;
  name: string;
  nameKey: string;
  parentId: string | null;
}

export function planPlacementRenames(input: {
  entries: readonly PlacementRenameEntry[];
  conflictsByKey: ReadonlyMap<string, ReadonlySet<string>>;
  organizationId: string;
}): PlacementRename[] {
  const scope: NodeScope = {
    spaceType: "LIBRARY",
    organizationId: input.organizationId,
  };
  const claimedByKey = new Map<string, Set<string>>();
  const renames: PlacementRename[] = [];

  for (const entry of input.entries) {
    if (entry.currentName === entry.finalName) continue;
    const name = entry.finalName.trim();
    if (!name) {
      throw new ApiError({
        code: "bad_request",
        message: "Name cannot be empty",
      });
    }
    const nameKey = nameKeyOf(name);
    const key = `${nameKey}|${scopeRowKey(scope, entry.parentId)}`;
    const stored = input.conflictsByKey.get(key);
    const blockedByDb =
      stored !== undefined &&
      [...stored].some((id) => id !== entry.placementId);
    const blockedByBatch = Boolean(claimedByKey.get(key)?.size);
    if (blockedByDb || blockedByBatch) {
      throw new NodeNameConflictError(name);
    }
    const claimed = claimedByKey.get(key) ?? new Set<string>();
    claimed.add(entry.placementId);
    claimedByKey.set(key, claimed);
    renames.push({
      placementId: entry.placementId,
      name,
      nameKey,
      parentId: entry.parentId,
    });
  }

  return renames;
}
