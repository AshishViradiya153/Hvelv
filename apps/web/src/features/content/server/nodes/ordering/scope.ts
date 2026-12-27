import { eq, type SQL } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

/** The space a node lives in; every tree operation is scoped to one. */
export type NodeScope =
  | {
      spaceType: "DATAROOM";
      dataRoomId: string;
      organizationId: string;
    }
  | {
      spaceType: "LIBRARY";
      organizationId: string;
    }
  | {
      spaceType: "PERSONAL";
      organizationId: string;
      /** The member who owns this private tree. */
      ownerId: string;
    };

export function nodeScopeKey(scope: NodeScope): string {
  switch (scope.spaceType) {
    case "DATAROOM":
      return `R:${scope.dataRoomId}`;
    case "PERSONAL":
      return `P:${scope.organizationId}:${scope.ownerId}`;
    case "LIBRARY":
    default:
      return `L:${scope.organizationId}`;
  }
}

/** Space-only columns; personal adds its owner predicate. */
export function nodeScopeWhere(t: typeof node, scope: NodeScope): SQL {
  switch (scope.spaceType) {
    case "DATAROOM":
      return andAll(
        eq(t.spaceType, "DATAROOM"),
        eq(t.dataRoomId, scope.dataRoomId),
        eq(t.organizationId, scope.organizationId),
      );
    case "PERSONAL":
      return andAll(
        eq(t.spaceType, "PERSONAL"),
        eq(t.organizationId, scope.organizationId),
        eq(t.ownerId, scope.ownerId),
      );
    case "LIBRARY":
    default:
      return andAll(
        eq(t.spaceType, "LIBRARY"),
        eq(t.organizationId, scope.organizationId),
      );
  }
}
