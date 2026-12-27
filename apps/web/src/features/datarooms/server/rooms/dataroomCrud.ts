import { emit, notifyRoomArchived } from "@/features/notifications/server";

import "server-only";

import { waitUntil } from "@vercel/functions";

import {
  afterCommit,
  and,
  db,
  eq,
  inArray,
  ne,
  sql,
  type TxClient,
} from "@hvelv/db";
import { dataRoom } from "@hvelv/db/schema";

import { claimCapTx } from "@/features/billing/server";
import { existsLibraryPlacement } from "@/features/content/server";
import {
  lockWritableRoomTx,
  normalizedRoomName,
  roomNameLockKey,
} from "@/features/datarooms/server/rooms/roomLocks";
import { upsertDocsInFolderTx } from "@/features/datarooms/server/transfer/transferDocuments";
import { revalidateOrgLinkData } from "@/features/links/server";
import { syncNewContentLinkPerms } from "@/features/sharing/server";
import { claimRowVersion, VERSIONED } from "@/lib/api/rowVersion";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { buildObjectDispatch } from "@/lib/webhooks/objectDispatch";

type DataroomCrudError =
  | "conflict"
  | "not_found"
  | "dataroom_not_found"
  | "document_not_found"
  | "folder_not_found"
  | "archived"
  | "forbidden"
  | "noop"
  | "failed";

export type DataroomCrud<T> =
  { ok: true; data: T } | { ok: false; error: DataroomCrudError };

export interface DataroomRecord {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  enableQA: boolean;
  isArchived: boolean;
  roomOnlyUploads: boolean;
  purposeType: string | null;
  customPurpose: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DataroomPatch {
  name?: string | undefined;
  description?: string | null | undefined;
  enableQA?: boolean | undefined;
  isArchived?: boolean | undefined;
  roomOnlyUploads?: boolean | undefined;
  purposeType?: string | null | undefined;
  customPurpose?: string | null | undefined;
}

export interface RoomUser {
  id: string;
  name: string | null;
  email: string;
  /** Actor visibility scope for document accessibility checks during
   * staging. Required: omitted scope must fail closed, never open. */
  scope: "ALL" | "SHARED";
}

const DATAROOM_RETURNING = {
  id: dataRoom.id,
  name: dataRoom.name,
  description: dataRoom.description,
  organizationId: dataRoom.organizationId,
  enableQA: dataRoom.enableQA,
  isArchived: dataRoom.isArchived,
  roomOnlyUploads: dataRoom.roomOnlyUploads,
  purposeType: dataRoom.purposeType,
  customPurpose: dataRoom.customPurpose,
  createdAt: dataRoom.createdAt,
  updatedAt: dataRoom.updatedAt,
} as const;

function toDataroomRecord(row: {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  enableQA: boolean;
  isArchived: boolean;
  roomOnlyUploads: boolean;
  purposeType: string | null;
  customPurpose: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DataroomRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    organizationId: row.organizationId,
    enableQA: row.enableQA,
    isArchived: row.isArchived,
    roomOnlyUploads: row.roomOnlyUploads,
    purposeType: row.purposeType,
    customPurpose: row.customPurpose,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function createDataroomCore<TSeed = void>(params: {
  organizationId: string;
  ownerId: string;
  name: string;
  description?: string | null | undefined;
  purposeType?: string | null | undefined;
  customPurpose?: string | null | undefined;
  userId?: string | null | undefined;
  /** Runs in the create tx after insert (e.g. seeding folders from a source
   * folder); a throw rolls the whole create back. */
  onCreated?:
    | ((
        tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
        room: { id: string; name: string },
      ) => Promise<TSeed>)
    | undefined;
}): Promise<
  DataroomCrud<{
    dataRoom: DataroomRecord;
    dispatch: Dispatch | null;
    seed: TSeed | undefined;
  }>
> {
  const { organizationId, ownerId } = params;
  const name = params.name.trim();
  const description = params.description ?? null;
  const purposeType = params.purposeType ?? null;
  const customPurpose = params.customPurpose ?? null;
  const comparisonName = normalizedRoomName(name);

  // Early check; authoritative check is inside Tx.
  const existing = await db.query.dataRoom.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          sql`lower(btrim(${t.name})) = ${comparisonName}`,
        ),
    },
  });

  if (existing) {
    return { ok: false, error: "conflict" };
  }

  const row = await db.transaction(async (tx) => {
    await advisoryXactLock(tx, roomNameLockKey(organizationId, name));
    await claimCapTx(tx, organizationId, "datarooms");
    const insideExists = await tx.query.dataRoom.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            sql`lower(btrim(${t.name})) = ${comparisonName}`,
          ),
      },
    });
    // Name taken: nothing written yet, so returning commits nothing.
    if (insideExists) return null;

    const [inserted] = await tx
      .insert(dataRoom)
      .values({
        name,
        description,
        organizationId,
        ownerId,
        enableQA: false,
        isArchived: false,
        purposeType,
        customPurpose,
      })
      .returning(DATAROOM_RETURNING);
    if (!inserted) throw new Error("Dataroom insert returned no row");

    const seed = params.onCreated
      ? await params.onCreated(tx, inserted)
      : undefined;
    const dispatch = await buildObjectDispatch({
      tx,
      organizationId,
      object: "dataroom",
      action: "created",
      subject: { kind: "dataroom", id: inserted.id, name: inserted.name },
      userId: params.userId,
    });
    return { row: inserted, dispatch, seed };
  });
  if (!row) return { ok: false, error: "conflict" };
  return {
    ok: true,
    data: {
      dataRoom: toDataroomRecord(row.row),
      dispatch: row.dispatch,
      seed: row.seed,
    },
  };
}

export async function updateDataroomCore(params: {
  organizationId: string;
  id: string;
  patch: DataroomPatch;
  seesAll: boolean;
  qaFeatureAllowed: boolean;
  userId?: string | null | undefined;
  ifMatch?: number | null | undefined;
}): Promise<
  DataroomCrud<{
    dataRoom: DataroomRecord;
    previous: {
      name: string;
      enableQA: boolean;
      purposeType: string | null;
      customPurpose: string | null;
      description: string | null;
      roomOnlyUploads: boolean;
    };
    dispatch: Dispatch | null;
  }>
> {
  const { organizationId, id, seesAll, qaFeatureAllowed } = params;
  const patch =
    params.patch.name !== undefined
      ? { ...params.patch, name: params.patch.name.trim() }
      : params.patch;

  return db.transaction(async (tx) => {
    await claimRowVersion(
      tx,
      VERSIONED.dataroom,
      id,
      organizationId,
      params.ifMatch,
    );
    const locked = await tx
      .select({
        id: dataRoom.id,
        name: dataRoom.name,
        enableQA: dataRoom.enableQA,
        isArchived: dataRoom.isArchived,
        purposeType: dataRoom.purposeType,
        customPurpose: dataRoom.customPurpose,
        description: dataRoom.description,
        roomOnlyUploads: dataRoom.roomOnlyUploads,
      })
      .from(dataRoom)
      .where(
        and(eq(dataRoom.id, id), eq(dataRoom.organizationId, organizationId)),
      )
      .for("update")
      .limit(1);
    const room = locked[0];

    if (!room) {
      return { ok: false, error: "not_found" } as const;
    }

    // Archive gate - archived rooms are read-only except an explicit admin unarchive.

    if (patch.name !== undefined && patch.name !== room.name) {
      const comparisonName = normalizedRoomName(patch.name);
      await advisoryXactLock(tx, roomNameLockKey(organizationId, patch.name));
      const conflicting = await tx.query.dataRoom.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              sql`lower(btrim(${t.name})) = ${comparisonName}`,
              ne(t.id, id),
            ),
        },
      });

      if (conflicting) {
        return { ok: false, error: "conflict" } as const;
      }
    }

    // Plan gate - enabling QA requires a plan that unlocks it.
    if (patch.enableQA === !qaFeatureAllowed) {
      return { ok: false, error: "forbidden" } as const;
    }

    // Archive/unarchive mirrors the admin-only archiveRoom/unarchiveRoom actions.
    if (
      patch.isArchived !== undefined &&
      patch.isArchived !== room.isArchived &&
      !seesAll
    ) {
      return { ok: false, error: "forbidden" } as const;
    }

    // Un-archiving puts the room back in the metered pool, so it claims the
    // dataroom cap again.

    const set: DataroomPatch & { updatedAt: Date } = { updatedAt: new Date() };
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.description !== undefined) set.description = patch.description;
    if (patch.enableQA !== undefined) set.enableQA = patch.enableQA;
    if (patch.isArchived !== undefined) set.isArchived = patch.isArchived;
    if (patch.roomOnlyUploads !== undefined) {
      set.roomOnlyUploads = patch.roomOnlyUploads;
    }
    if (patch.purposeType !== undefined) set.purposeType = patch.purposeType;
    if (patch.customPurpose !== undefined)
      set.customPurpose = patch.customPurpose;

    const [row] = await tx
      .update(dataRoom)
      .set(set)
      .where(
        and(eq(dataRoom.id, id), eq(dataRoom.organizationId, organizationId)),
      )
      .returning(DATAROOM_RETURNING);

    if (!row) {
      return { ok: false, error: "not_found" } as const;
    }

    const updatedFields: string[] = [];
    if (room.name !== row.name) updatedFields.push("name");
    if ((room.description ?? null) !== (row.description ?? null)) {
      updatedFields.push("description");
    }
    if (room.enableQA !== row.enableQA) updatedFields.push("enableQA");
    if (room.isArchived !== row.isArchived) updatedFields.push("isArchived");
    if (Boolean(room.roomOnlyUploads) !== Boolean(row.roomOnlyUploads)) {
      updatedFields.push("roomOnlyUploads");
    }
    if ((room.purposeType ?? null) !== (row.purposeType ?? null)) {
      updatedFields.push("purposeType");
    }
    if ((room.customPurpose ?? null) !== (row.customPurpose ?? null)) {
      updatedFields.push("customPurpose");
    }

    const action =
      patch.isArchived !== undefined && patch.isArchived !== room.isArchived
        ? patch.isArchived
          ? "archived"
          : "unarchived"
        : "updated";

    const dispatch =
      updatedFields.length === 0
        ? null
        : await buildObjectDispatch({
            tx,
            organizationId,
            object: "dataroom",
            action,
            subject: { kind: "dataroom", id: row.id, name: row.name },
            userId: params.userId,
            updatedFields,
          });

    // Viewer link payloads cache the room's archived flag; drop only this
    // org's payloads once the write commits (covers both dashboard and v1).
    afterCommit(() => revalidateOrgLinkData(organizationId));

    if (action === "archived" || action === "unarchived") {
      // Defer past commit: a rollback must not notify an archive that
      // never landed.
      afterCommit(() =>
        waitUntil(
          emit("room:archived", () =>
            notifyRoomArchived({
              organizationId,
              dataRoomId: id,
              archived: action === "archived",
              actorUserId: params.userId ?? null,
            }),
          ),
        ),
      );
    }

    return {
      ok: true,
      data: {
        dataRoom: toDataroomRecord(row),
        previous: {
          name: room.name,
          enableQA: room.enableQA,
          purposeType: room.purposeType ?? null,
          customPurpose: room.customPurpose ?? null,
          description: room.description ?? null,
          roomOnlyUploads: Boolean(room.roomOnlyUploads),
        },
        dispatch,
      },
    } as const;
  });
}

interface AddedDataroomDocument {
  id: string;
  name: string;
}

export type AddDataroomDocs = {
  added: number;
  restored: number;
  addedDocuments: AddedDataroomDocument[];
  restoredDocuments: AddedDataroomDocument[];
  processedDocuments: AddedDataroomDocument[];
  folderName: string | null;
};

export async function addDataroomDocsCore(params: {
  organizationId: string;
  dataRoomId: string;
  documentIds: string[];
  folderId?: string | null | undefined;
  actor: RoomUser;
  client?: TxClient | undefined;
}): Promise<DataroomCrud<AddDataroomDocs>> {
  const client = params.client ?? db;
  const { organizationId, dataRoomId, documentIds } = params;
  const folderId = params.folderId ?? null;

  const uniqueDocumentIds = Array.from(new Set(documentIds));

  const room = await client.query.dataRoom.findFirst({
    columns: { id: true, isArchived: true },
    where: { id: dataRoomId, organizationId },
  });

  if (!room) {
    return { ok: false, error: "dataroom_not_found" };
  }
  if (room.isArchived) {
    return { ok: false, error: "archived" };
  }

  const documents = await client.query.document.findMany({
    columns: { id: true, name: true, ownerId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, uniqueDocumentIds),
          eq(t.organizationId, organizationId),
          eq(t.status, "active"),
          existsLibraryPlacement(t.id, "active", organizationId),
        ),
    },
  });

  if (documents.length !== uniqueDocumentIds.length) {
    return { ok: false, error: "not_found" };
  }

  let targetFolderName: string | null = null;
  if (folderId) {
    const targetFolder = await client.query.node.findFirst({
      columns: { id: true, name: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, folderId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });

    if (!targetFolder) {
      return { ok: false, error: "folder_not_found" };
    }
    targetFolderName = targetFolder.name;
  }

  // Junction classification runs inside the transaction via the shared upsert, so a
  // concurrent trash can't race the snapshot and leave a junction in the wrong state.
  const up = await client.transaction(async (tx) => {
    await lockWritableRoomTx(tx, dataRoomId, organizationId);
    const r = await upsertDocsInFolderTx(tx, {
      organizationId,
      dataRoomId,
      documentIds: uniqueDocumentIds,
      targetFolderId: folderId,
    });
    if (!r.ok) {
      throw new Error(r.error);
    }
    // Same transaction as the placements: see syncNewContentLinkPerms.
    await syncNewContentLinkPerms({
      client: tx,
      dataRoomId,
      documents: r.processedDocumentIds.map((documentId) => ({
        documentId,
        roomFolderId: folderId,
      })),
    });
    return r;
  });

  if (up.processedDocumentIds.length === 0) {
    return { ok: false, error: "noop" };
  }

  const nameById = new Map(documents.map((doc) => [doc.id, doc.name] as const));
  const toAddedDocuments = (ids: string[]): AddedDataroomDocument[] =>
    ids.map((id) => ({ id, name: nameById.get(id) ?? id }));

  return {
    ok: true,
    data: {
      added: up.createdDocumentIds.length,
      restored: up.restoredDocumentIds.length,
      addedDocuments: toAddedDocuments(up.createdDocumentIds),
      restoredDocuments: toAddedDocuments(up.restoredDocumentIds),
      processedDocuments: toAddedDocuments(up.processedDocumentIds),
      folderName: targetFolderName,
    },
  };
}
