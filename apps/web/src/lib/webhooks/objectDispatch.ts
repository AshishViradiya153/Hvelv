import "server-only";

import { and, eq, inArray, sql, type DbOrTx } from "@hvelv/db";
import {
  dataRoom,
  document,
  DocumentVersion,
  node,
  ViewerGroup,
  ViewerGroupMembership,
} from "@hvelv/db/schema";
import {
  WEBHOOK_EVENT_CATALOG,
  type WebhookEventOperation,
  type WebhookObjectAction,
} from "@hvelv/shared/webhooks/events";

import {
  buildDispatchBatchFromSnapshot,
  resolveDispatchSnapshot,
  type Dispatch,
} from "@/lib/webhooks/buildDispatch";
import type {
  WebhookEventPayloadOf,
  WebhookRecordActions,
  WebhookRecordPayloads,
} from "@/lib/webhooks/eventPayloads";

type ResolvedNodeSubject = {
  object: "document" | "folder";
  subject: ObjectDispatchSubject;
};

/** Batched placement resolution; personal placements and non-content nodes → null slots. */
async function resolveNodeSubjects(
  tx: DbOrTx,
  nodeIds: readonly string[],
  organizationId: string,
): Promise<Array<ResolvedNodeSubject | null>> {
  if (nodeIds.length === 0) return [];
  const foundRows = await tx.query.node.findMany({
    columns: {
      id: true,
      name: true,
      nodeType: true,
      spaceType: true,
      documentId: true,
      dataRoomId: true,
    },
    where: { organizationId, RAW: (t) => inArray(t.id, [...nodeIds]) },
  });
  const nodeById = new Map(foundRows.map((row) => [row.id, row]));
  const documentIds = [
    ...new Set(
      foundRows.flatMap((row) => (row.documentId ? [row.documentId] : [])),
    ),
  ];
  const docRows =
    documentIds.length > 0
      ? await tx.query.document.findMany({
          columns: {
            id: true,
            description: true,
            ownerId: true,
            isArchived: true,
            downloadOnly: true,
          },
          where: { organizationId, RAW: (t) => inArray(t.id, documentIds) },
        })
      : [];
  const docById = new Map(docRows.map((row) => [row.id, row]));
  return nodeIds.map((nodeId): ResolvedNodeSubject | null => {
    const found = nodeById.get(nodeId);
    if (!found) return null;
    if (found.nodeType === "FOLDER") {
      if (found.spaceType === "PERSONAL") return null;
      return {
        object: "folder",
        subject: {
          kind: "folder",
          id: found.id,
          nodeId: found.id,
          name: found.name,
        },
      };
    }
    if (
      found.nodeType === "DOCUMENT" &&
      (found.spaceType === "LIBRARY" || found.spaceType === "DATAROOM") &&
      found.documentId
    ) {
      const doc = docById.get(found.documentId);
      return {
        object: "document",
        subject: {
          kind: "document",
          id: found.documentId,
          nodeId: found.id,
          name: found.name,
          dataRoomId: found.dataRoomId ?? undefined,
          ...(doc
            ? {
                description: doc.description,
                ownerId: doc.ownerId,
                isArchived: doc.isArchived,
                downloadOnly: doc.downloadOnly,
              }
            : {}),
        },
      };
    }
    return null;
  });
}

/** Documents dispatch before folders; within each kind, input order. */
export async function buildNodeDispatchBatch(
  tx: DbOrTx,
  args: {
    organizationId: string;
    nodeIds: readonly string[];
    action:
      "created" | "updated" | "trashed" | "restored" | "permanently_deleted";
    userId?: string | null | undefined;
    updatedFields?: string[] | undefined;
  },
): Promise<Dispatch[]> {
  const resolved = await resolveNodeSubjects(
    tx,
    args.nodeIds,
    args.organizationId,
  );
  const dispatches: Dispatch[] = [];
  for (const object of ["document", "folder"] as const) {
    const subjects = resolved.flatMap((entry) =>
      entry?.object === object ? [entry.subject] : [],
    );
    if (subjects.length === 0) continue;
    dispatches.push(
      ...(await buildObjectDispatchBatch({
        tx,
        organizationId: args.organizationId,
        object,
        action: args.action,
        subjects,
        userId: args.userId,
        updatedFields: args.updatedFields,
      })),
    );
  }
  return dispatches;
}

export async function buildNodeDispatch(
  tx: DbOrTx,
  args: {
    organizationId: string;
    nodeId: string;
    action:
      "created" | "updated" | "trashed" | "restored" | "permanently_deleted";
    userId?: string | null | undefined;
    updatedFields?: string[] | undefined;
  },
): Promise<Dispatch | null> {
  const [dispatch] = await buildNodeDispatchBatch(tx, {
    organizationId: args.organizationId,
    nodeIds: [args.nodeId],
    action: args.action,
    userId: args.userId,
    updatedFields: args.updatedFields,
  });
  return dispatch ?? null;
}

/** Permanent delete fires for active and trashed nodes alike.
 *  Call before the delete in the same tx: resolution needs the live row. */
export async function buildDestroyDispatch(
  tx: DbOrTx,
  args: {
    organizationId: string;
    nodeId: string;
    userId?: string | null | undefined;
  },
): Promise<Dispatch | null> {
  const found = await tx.query.node.findFirst({
    columns: { status: true },
    where: { id: args.nodeId, organizationId: args.organizationId },
  });
  if (!found) return null;
  return buildNodeDispatch(tx, { ...args, action: "permanently_deleted" });
}

type RecordDispatchSubjectFields = {
  id: string;
  /** Placement node id when the subject came from a node row. */
  nodeId?: string | null | undefined;
  name: string | null;
  description?: string | null | undefined;
  ownerId?: string | null | undefined;
  isArchived?: boolean | undefined;
  downloadOnly?: boolean | undefined;
  dataRoomId?: string | null | undefined;
  allowForEveryone?: boolean | undefined;
  parentId?: string | null | undefined;
  memberCount?: number | undefined;
  primaryVersion?: { id: string; versionNumber: number } | null | undefined;
  enableQA?: boolean | undefined;
  purposeType?: string | null | undefined;
};

type RecordDispatchSubject = RecordDispatchSubjectFields & {
  kind: "document" | "folder" | "dataroom" | "group";
};

export type ObjectDispatchSubject =
  | (RecordDispatchSubject & { kind: "document" })
  | (RecordDispatchSubject & { kind: "folder" })
  | (RecordDispatchSubject & { kind: "dataroom" })
  | (RecordDispatchSubject & { kind: "group" })
  | { kind: "viewer"; id: string; email: string | null; name: string | null };

type ObjectDispatchSubjectOf<K extends keyof WebhookRecordPayloads> = Extract<
  ObjectDispatchSubject,
  { kind: K }
>;

/** The record nests the subject under its object name, matching receiver schemas. */
export function subjectPayloadOf(subject: ObjectDispatchSubject) {
  return subject.kind === "viewer"
    ? { id: subject.id, email: subject.email, name: subject.name }
    : {
        id: subject.id,
        ...("nodeId" in subject && subject.nodeId !== undefined
          ? { node_id: subject.nodeId }
          : {}),
        name: subject.name,
        ...("description" in subject && subject.description !== undefined
          ? { description: subject.description }
          : {}),
        ...("ownerId" in subject && subject.ownerId !== undefined
          ? { owner_id: subject.ownerId }
          : {}),
        ...("isArchived" in subject && subject.isArchived !== undefined
          ? { is_archived: subject.isArchived }
          : {}),
        ...("downloadOnly" in subject && subject.downloadOnly !== undefined
          ? { download_only: subject.downloadOnly }
          : {}),
        ...("dataRoomId" in subject && subject.dataRoomId !== undefined
          ? { dataroom_id: subject.dataRoomId }
          : {}),
        ...("allowForEveryone" in subject &&
        subject.allowForEveryone !== undefined
          ? { allow_for_everyone: subject.allowForEveryone }
          : {}),
        ...("parentId" in subject && subject.parentId !== undefined
          ? { parent_id: subject.parentId }
          : {}),
        ...("memberCount" in subject && subject.memberCount !== undefined
          ? { member_count: subject.memberCount }
          : {}),
        ...("primaryVersion" in subject && subject.primaryVersion !== undefined
          ? { primary_version: subject.primaryVersion }
          : {}),
        ...("enableQA" in subject && subject.enableQA !== undefined
          ? { enable_qa: subject.enableQA }
          : {}),
        ...("purposeType" in subject && subject.purposeType !== undefined
          ? { purpose_type: subject.purposeType }
          : {}),
      };
}

function assertCatalogOperation(object: string, action: string): void {
  // Runtime catalog enforcement at the stringly-typed choke point:
  // non-catalog operations must never reach wildcard subscribers.
  const catalogActions = (
    WEBHOOK_EVENT_CATALOG as Record<string, readonly string[]>
  )[object];
  if (!catalogActions?.includes(action) || action === "*") {
    throw new Error(`Unknown webhook operation ${object}.${action}`);
  }
}

/** Fill missing enrichment fields with one IN query per kind, in place. */
async function enrichSubjects(
  tx: DbOrTx,
  organizationId: string,
  subjects: ObjectDispatchSubject[],
): Promise<void> {
  const documentIds = [
    ...new Set(
      subjects.flatMap((subject) =>
        subject.kind === "document" && subject.primaryVersion === undefined
          ? [subject.id]
          : [],
      ),
    ),
  ];
  if (documentIds.length > 0) {
    const primaries = await tx
      .select({
        documentId: DocumentVersion.documentId,
        id: DocumentVersion.id,
        versionNumber: DocumentVersion.versionNumber,
      })
      .from(DocumentVersion)
      .innerJoin(document, eq(DocumentVersion.documentId, document.id))
      .where(
        and(
          inArray(DocumentVersion.documentId, documentIds),
          eq(DocumentVersion.isPrimary, true),
          eq(document.organizationId, organizationId),
        ),
      );
    const primaryById = new Map(
      primaries.map((row) => [
        row.documentId,
        { id: row.id, versionNumber: row.versionNumber },
      ]),
    );
    for (const subject of subjects) {
      if (subject.kind === "document" && subject.primaryVersion === undefined) {
        subject.primaryVersion = primaryById.get(subject.id) ?? null;
      }
    }
  }

  const folderIds = [
    ...new Set(
      subjects.flatMap((subject) =>
        subject.kind === "folder" && subject.parentId === undefined
          ? [subject.id]
          : [],
      ),
    ),
  ];
  if (folderIds.length > 0) {
    const parents = await tx
      .select({ id: node.id, parentId: node.parentId })
      .from(node)
      .where(
        and(
          inArray(node.id, folderIds),
          eq(node.organizationId, organizationId),
        ),
      );
    const parentById = new Map(parents.map((row) => [row.id, row.parentId]));
    for (const subject of subjects) {
      if (subject.kind === "folder" && subject.parentId === undefined) {
        subject.parentId = parentById.get(subject.id) ?? null;
      }
    }
  }

  const groupIds = [
    ...new Set(
      subjects.flatMap((subject) =>
        subject.kind === "group" && subject.memberCount === undefined
          ? [subject.id]
          : [],
      ),
    ),
  ];
  if (groupIds.length > 0) {
    const scoped = await tx
      .select({ id: ViewerGroup.id })
      .from(ViewerGroup)
      .where(
        and(
          inArray(ViewerGroup.id, groupIds),
          eq(ViewerGroup.organizationId, organizationId),
        ),
      );
    const scopedIds = scoped.map((row) => row.id);
    const counts =
      scopedIds.length > 0
        ? await tx
            .select({
              groupId: ViewerGroupMembership.groupId,
              count: sql<number>`count(*)::int`,
            })
            .from(ViewerGroupMembership)
            .where(inArray(ViewerGroupMembership.groupId, scopedIds))
            .groupBy(ViewerGroupMembership.groupId)
        : [];
    const countById = new Map(counts.map((row) => [row.groupId, row.count]));
    const scopedSet = new Set(scopedIds);
    for (const subject of subjects) {
      if (subject.kind === "group" && subject.memberCount === undefined) {
        subject.memberCount = scopedSet.has(subject.id)
          ? (countById.get(subject.id) ?? 0)
          : 0;
      }
    }
  }

  const roomIds = [
    ...new Set(
      subjects.flatMap((subject) =>
        subject.kind === "dataroom" &&
        subject.description === undefined &&
        subject.isArchived === undefined &&
        subject.enableQA === undefined
          ? [subject.id]
          : [],
      ),
    ),
  ];
  if (roomIds.length > 0) {
    const rooms = await tx
      .select({
        id: dataRoom.id,
        description: dataRoom.description,
        isArchived: dataRoom.isArchived,
        enableQA: dataRoom.enableQA,
        purposeType: dataRoom.purposeType,
      })
      .from(dataRoom)
      .where(
        and(
          inArray(dataRoom.id, roomIds),
          eq(dataRoom.organizationId, organizationId),
        ),
      );
    const roomById = new Map(rooms.map((row) => [row.id, row]));
    for (const subject of subjects) {
      if (
        subject.kind === "dataroom" &&
        subject.description === undefined &&
        subject.isArchived === undefined &&
        subject.enableQA === undefined
      ) {
        const room = roomById.get(subject.id);
        if (room) {
          subject.description = room.description;
          subject.isArchived = room.isArchived;
          subject.enableQA = room.enableQA;
          subject.purposeType = room.purposeType;
        }
      }
    }
  }
}

export async function buildObjectDispatchBatch<
  K extends keyof WebhookRecordPayloads,
>(args: {
  tx: DbOrTx;
  organizationId: string;
  object: K;
  action: WebhookRecordActions[K] & WebhookObjectAction<K>;
  subjects: readonly ObjectDispatchSubjectOf<K>[];
  userId?: string | null | undefined;
  updatedFields?: string[] | undefined;
}): Promise<Dispatch[]> {
  assertCatalogOperation(args.object, args.action);
  if (args.subjects.length === 0) return [];
  const operation = {
    object: args.object,
    action: args.action,
  } as WebhookEventOperation;
  // Snapshot first: no subscribers means no enrichment queries at all.
  const snapshot = await resolveDispatchSnapshot(
    args.tx,
    args.organizationId,
    operation,
  );
  if (!snapshot) return [];
  const subjects = args.subjects.map((subject) => ({ ...subject }));
  await enrichSubjects(args.tx, args.organizationId, subjects);
  const recordPayload = (subject: ObjectDispatchSubjectOf<K>) =>
    ({
      organization_id: args.organizationId,
      [args.object]: subjectPayloadOf(subject),
    }) as WebhookRecordPayloads[K];
  return buildDispatchBatchFromSnapshot({
    tx: args.tx,
    organizationId: args.organizationId,
    operation: { object: args.object, action: args.action },
    snapshot,
    payloads: subjects.map(recordPayload) as Array<
      WebhookEventPayloadOf<K, WebhookRecordActions[K] & WebhookObjectAction<K>>
    >,
    userId: args.userId,
    updatedFields: args.updatedFields,
  });
}

export async function buildObjectDispatch<
  K extends keyof WebhookRecordPayloads,
>(args: {
  tx: DbOrTx;
  organizationId: string;
  object: K;
  action: WebhookRecordActions[K] & WebhookObjectAction<K>;
  subject: ObjectDispatchSubjectOf<K>;
  userId?: string | null | undefined;
  updatedFields?: string[] | undefined;
}): Promise<Dispatch | null> {
  const [dispatch] = await buildObjectDispatchBatch({
    tx: args.tx,
    organizationId: args.organizationId,
    object: args.object,
    action: args.action,
    subjects: [args.subject],
    userId: args.userId,
    updatedFields: args.updatedFields,
  });
  return dispatch ?? null;
}

export async function buildDocumentDispatch(
  tx: DbOrTx,
  args: {
    organizationId: string;
    documents: Array<{ id: string; name: string | null }>;
    userId?: string | null | undefined;
  },
): Promise<Dispatch[]> {
  return buildObjectDispatchBatch({
    tx,
    organizationId: args.organizationId,
    object: "document",
    action: "created",
    subjects: args.documents.map((doc) => ({
      kind: "document" as const,
      id: doc.id,
      name: doc.name,
    })),
    userId: args.userId,
  });
}
