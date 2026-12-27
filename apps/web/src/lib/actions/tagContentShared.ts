import "server-only";

import { db, eq, exists, sql, type DbOrTx, type SQL } from "@hvelv/db";
import { dataRoom, Link, LinkTag, node } from "@hvelv/db/schema";

import { lockTagsTx } from "@/features/tags/server/findMissingTags";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

import {
  InvalidTagSelectionError,
  type DocumentTagPlacement,
} from "./tagShared";

function linkBelongsToOrgFilter(organizationId: string, t: typeof Link): SQL {
  // Link.organizationId is NOT NULL and authoritative; joining through the
  // document/room could only widen access if those rows disagreed.
  return eq(t.organizationId, organizationId);
}

export function roomNodeBelongsToOrgFilter(
  organizationId: string,
  t: typeof node,
) {
  return exists(
    sql`(select 1 from ${dataRoom} where ${dataRoom.id} = ${t.dataRoomId} and ${dataRoom.organizationId} = ${organizationId})`,
  );
}

export async function findOrgLink(
  linkId: string,
  organizationId: string,
  actor?: {
    userId: string;
    scope: "ALL" | "SHARED";
  },
): Promise<{
  id: string;
  documentId: string | null;
  dataRoomId: string | null;
} | null> {
  const row =
    (await db.query.Link.findFirst({
      columns: { id: true, documentId: true, dataRoomId: true },
      where: {
        RAW: (t) =>
          andAll(eq(t.id, linkId), linkBelongsToOrgFilter(organizationId, t)),
      },
    })) ?? null;
  if (!row) return null;
  if (row.dataRoomId && actor) {
    if (
      !(await roomVisibleToActor(row.dataRoomId, {
        userId: actor.userId,
        scope: actor.scope,
      }))
    ) {
      return null;
    }
  }
  if (row.documentId && !row.dataRoomId && actor) {
    try {
      await assertDocumentAccess(organizationId, row.documentId, {
        userId: actor.userId,
        scope: actor.scope,
      });
    } catch {
      return null;
    }
  }
  return row;
}

export async function setLinkTagIds(
  linkId: string,
  organizationId: string,
  tagIds: string[],
  actor: {
    userId: string;
    scope: "ALL" | "SHARED";
  },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Entity row before tag rows (global lock order); re-lock + re-scope the
    // link because the caller's check raced delete/retarget.
    const [locked] = await tx
      .select({
        id: Link.id,
        documentId: Link.documentId,
        dataRoomId: Link.dataRoomId,
      })
      .from(Link)
      .where(
        andAll(
          eq(Link.id, linkId),
          linkBelongsToOrgFilter(organizationId, Link),
        ),
      )
      .for("update");
    if (!locked) return false;
    if (
      locked.dataRoomId &&
      !(await roomVisibleToActor(locked.dataRoomId, actor))
    ) {
      return false;
    }
    if (locked.documentId && !locked.dataRoomId) {
      try {
        await assertDocumentAccess(organizationId, locked.documentId, actor);
      } catch {
        return false;
      }
    }
    await assertTagsStillExistTx(tx, organizationId, tagIds);
    await tx.delete(LinkTag).where(eq(LinkTag.linkId, linkId));
    if (tagIds.length > 0) {
      await tx
        .insert(LinkTag)
        .values(tagIds.map((tagId) => ({ linkId, tagId })));
    }
    return true;
  });
}

async function findDocumentTagNode(
  organizationId: string,
  documentId: string,
  dataRoomId: string | undefined,
  actorUserId: string,
) {
  if (dataRoomId) {
    return db.query.node.findFirst({
      columns: { id: true, dataRoomId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.documentId, documentId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            roomNodeBelongsToOrgFilter(organizationId, t),
          ),
      },
    });
  }
  // Deterministic legacy resolution: LIBRARY placement first (matches the
  // detail page's tag derivation), then the actor's PERSONAL placement.
  const library = await db.query.node.findFirst({
    columns: { id: true, dataRoomId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });
  if (library) return library;
  return db.query.node.findFirst({
    columns: { id: true, dataRoomId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "PERSONAL"),
          eq(t.ownerId, actorUserId),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });
}

/** Resolves the exact placement to tag: caller-provided nodeId (verified) or the legacy finder. */
export async function resolveDocumentTagPlacement(input: {
  organizationId: string;
  documentId: string;
  dataRoomId?: string | undefined;
  nodeId?: string | undefined;
  actorUserId: string;
}): Promise<DocumentTagPlacement | undefined> {
  const { organizationId, documentId, dataRoomId, actorUserId } = input;
  const nodeId = input.nodeId;
  if (!nodeId) {
    return findDocumentTagNode(
      organizationId,
      documentId,
      dataRoomId,
      actorUserId,
    );
  }
  const row = await db.query.node.findFirst({
    columns: { id: true, dataRoomId: true, spaceType: true, ownerId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, nodeId),
          eq(t.documentId, documentId),
          eq(t.organizationId, organizationId),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });
  if (!row) return undefined;
  if (row.spaceType === "PERSONAL" && row.ownerId !== actorUserId) {
    return undefined;
  }
  if (row.spaceType === "DATAROOM") {
    if (!row.dataRoomId) return undefined;
    if (dataRoomId && row.dataRoomId !== dataRoomId) return undefined;
    const room = await db.query.dataRoom.findFirst({
      columns: { id: true },
      where: { id: row.dataRoomId, organizationId },
    });
    if (!room) return undefined;
  } else if (dataRoomId) {
    return undefined;
  }
  return row;
}

/** Folder tag targets live in LIBRARY or PERSONAL space; PERSONAL rows are
 * additionally owner-gated at the call sites. */
export function folderTagSpaceFilter(t: typeof node) {
  return orAll(eq(t.spaceType, "LIBRARY"), eq(t.spaceType, "PERSONAL"));
}

export function isPersonalFolderDenied(
  row: { spaceType: string; ownerId: string | null },
  userId: string,
): boolean {
  return row.spaceType === "PERSONAL" && row.ownerId !== userId;
}

export async function assertTagsStillExistTx(
  tx: DbOrTx,
  organizationId: string,
  tagIds: string[],
): Promise<void> {
  const found = new Set(await lockTagsTx(tx, organizationId, tagIds));
  if ([...new Set(tagIds)].some((id) => !found.has(id))) {
    throw new InvalidTagSelectionError(
      "Some tags are invalid for this organization",
    );
  }
}
