import "server-only";

import { db, eq, isNull } from "@hvelv/db";

import {
  folderDbStatusFromFilter,
  type ContentFilter,
  type FolderDbStatus,
} from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";

const MAX_SIBLING_NAMES = 100;

export type FolderParentContext = {
  dataroom: { id: string; name: string } | null;
  parentId: string | null;
  parentName: string | null;
  folderRowListDbStatus: FolderDbStatus;
  existingSiblingNames: string[];
};

async function siblingNames(
  params:
    | {
        kind: "room";
        dataRoomId: string;
        parentId: string | null;
        status: FolderDbStatus;
      }
    | {
        kind: "library";
        organizationId: string;
        parentId: string | null;
        status: FolderDbStatus;
      }
    | {
        kind: "personal";
        organizationId: string;
        ownerId: string;
        parentId: string | null;
        status: FolderDbStatus;
      },
): Promise<string[]> {
  const rows = await db.query.node.findMany({
    columns: { name: true },
    where: {
      RAW: (t) => {
        const conds = [
          eq(t.nodeType, "FOLDER"),
          eq(t.status, params.status),
          params.parentId
            ? eq(t.parentId, params.parentId)
            : isNull(t.parentId),
        ];
        if (params.kind === "room") {
          conds.push(
            eq(t.dataRoomId, params.dataRoomId),
            eq(t.spaceType, "DATAROOM"),
          );
        } else if (params.kind === "personal") {
          conds.push(
            eq(t.organizationId, params.organizationId),
            eq(t.ownerId, params.ownerId),
            eq(t.spaceType, "PERSONAL"),
          );
        } else {
          conds.push(
            eq(t.organizationId, params.organizationId),
            eq(t.spaceType, "LIBRARY"),
          );
        }
        return andAll(...conds);
      },
    },
    orderBy: { name: "asc" },
    limit: MAX_SIBLING_NAMES,
  });
  return rows.map((r) => r.name);
}

/** Resolve the parent scope for folder creation by node id. Null = scope root. */
export async function resolveFolderParent(params: {
  organizationId: string;
  parentFolderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  activeFilter: ContentFilter;
  includeSiblingNames?: boolean | undefined;
  space?: "library" | "personal" | undefined;
  ownerId?: string | null | undefined;
}): Promise<
  { ok: true; ctx: FolderParentContext } | { ok: false; error: string }
> {
  const {
    organizationId,
    parentFolderId = null,
    dataRoomId = null,
    activeFilter,
    includeSiblingNames = false,
    space,
    ownerId,
  } = params;

  const folderRowListDbStatus = folderDbStatusFromFilter(activeFilter);

  if (dataRoomId) {
    const dataroom = await db.query.dataRoom.findFirst({
      columns: { id: true, name: true },
      where: { id: dataRoomId, organizationId },
    });
    if (!dataroom) {
      return {
        ok: false,
        error: "Dataroom not found or you don't have access",
      };
    }

    if (!parentFolderId) {
      return {
        ok: true,
        ctx: {
          dataroom,
          parentId: null,
          parentName: null,
          folderRowListDbStatus,
          existingSiblingNames: includeSiblingNames
            ? await siblingNames({
                kind: "room",
                dataRoomId,
                parentId: null,
                status: folderRowListDbStatus,
              })
            : [],
        },
      };
    }

    const parent = await db.query.node.findFirst({
      columns: { id: true, name: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, parentFolderId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, folderRowListDbStatus),
          ),
      },
    });
    if (!parent) {
      return { ok: false, error: "Parent folder not found" };
    }

    return {
      ok: true,
      ctx: {
        dataroom,
        parentId: parent.id,
        parentName: parent.name,
        folderRowListDbStatus,
        existingSiblingNames: includeSiblingNames
          ? await siblingNames({
              kind: "room",
              dataRoomId,
              parentId: parent.id,
              status: folderRowListDbStatus,
            })
          : [],
      },
    };
  }

  if (space === "personal") {
    if (!ownerId) {
      return { ok: false, error: "Personal parent not found" };
    }
    if (!parentFolderId) {
      return {
        ok: true,
        ctx: {
          dataroom: null,
          parentId: null,
          parentName: null,
          folderRowListDbStatus,
          existingSiblingNames: includeSiblingNames
            ? await siblingNames({
                kind: "personal",
                organizationId,
                ownerId,
                parentId: null,
                status: folderRowListDbStatus,
              })
            : [],
        },
      };
    }
    const parent = await db.query.node.findFirst({
      columns: { id: true, name: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, parentFolderId),
            eq(t.organizationId, organizationId),
            eq(t.ownerId, ownerId),
            eq(t.spaceType, "PERSONAL"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, folderRowListDbStatus),
          ),
      },
    });
    if (!parent) {
      return { ok: false, error: "Parent folder not found" };
    }
    return {
      ok: true,
      ctx: {
        dataroom: null,
        parentId: parent.id,
        parentName: parent.name,
        folderRowListDbStatus,
        existingSiblingNames: includeSiblingNames
          ? await siblingNames({
              kind: "personal",
              organizationId,
              ownerId,
              parentId: parent.id,
              status: folderRowListDbStatus,
            })
          : [],
      },
    };
  }

  if (!parentFolderId) {
    return {
      ok: true,
      ctx: {
        dataroom: null,
        parentId: null,
        parentName: null,
        folderRowListDbStatus,
        existingSiblingNames: includeSiblingNames
          ? await siblingNames({
              kind: "library",
              organizationId,
              parentId: null,
              status: folderRowListDbStatus,
            })
          : [],
      },
    };
  }

  const parent = await db.query.node.findFirst({
    columns: { id: true, name: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, parentFolderId),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, folderRowListDbStatus),
        ),
    },
  });
  if (!parent) {
    return { ok: false, error: "Parent folder not found" };
  }

  return {
    ok: true,
    ctx: {
      dataroom: null,
      parentId: parent.id,
      parentName: parent.name,
      folderRowListDbStatus,
      existingSiblingNames: includeSiblingNames
        ? await siblingNames({
            kind: "library",
            organizationId,
            parentId: parent.id,
            status: folderRowListDbStatus,
          })
        : [],
    },
  };
}
