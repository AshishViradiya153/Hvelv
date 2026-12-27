import "server-only";

import { db, eq, inArray, isNull, sql } from "@hvelv/db";
import { dataRoom, dataRoomExcludedMember } from "@hvelv/db/schema";

import { claimCapTx, featureAllowed } from "@/features/billing/server";
import { setLinkSections } from "@/features/datarooms/server/requests/linkSections";
import {
  lockWritableRoomTx,
  normalizedRoomName,
  roomNameLockKey,
} from "@/features/datarooms/server/rooms/roomLocks";
import { upsertDocsInFolderTx } from "@/features/datarooms/server/transfer/transferDocuments";
import { transferFoldersDb } from "@/features/datarooms/server/transfer/transferFoldersNative";
import {
  normalizeDuplicateInclude,
  type DuplicateInclude,
} from "@/features/datarooms/shared/duplicateInclude";
import { lockTagsTx } from "@/features/tags/server";
import { ApiError } from "@/lib/api/errors";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";
import { buildObjectDispatch } from "@/lib/webhooks/objectDispatch";

import {
  copyGroupsTx,
  copyLinksTx,
  copyPublishedQaTx,
  copyReviewMarkersTx,
  copyTasksTx,
  type RemapCtx,
  type RoomCopy,
} from "./duplicateRoomCopy";

export type { DuplicateInclude } from "@/features/datarooms/shared/duplicateInclude";

export async function duplicateRoomCore(params: {
  organizationId: string;
  sourceDataRoomId: string;
  name: string;
  userId: string;
  include: DuplicateInclude;
  scope?: "ALL" | "SHARED" | undefined;
}): Promise<RoomCopy> {
  const { organizationId, sourceDataRoomId, userId } = params;
  const name = params.name.trim();
  const include: DuplicateInclude = { ...params.include };
  const source = await db.query.dataRoom.findFirst({
    where: { id: sourceDataRoomId, organizationId },
  });
  if (!source) {
    return { ok: false, error: "Source dataroom not found" };
  }
  if (source.isArchived) {
    return { ok: false, error: "Cannot duplicate an archived dataroom" };
  }
  const existingName = await db.query.dataRoom.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          sql`lower(btrim(${t.name})) = ${normalizedRoomName(name)}`,
        ),
    },
  });
  if (existingName) {
    return { ok: false, error: "A data room with this name already exists" };
  }
  const [canGroups, canQa, canTasks] = await Promise.all([
    featureAllowed(organizationId, "dataroomGroups"),
    featureAllowed(organizationId, "qa"),
    featureAllowed(organizationId, "tasks"),
  ]);
  Object.assign(
    include,
    normalizeDuplicateInclude(include, {
      canGroups,
      canQa,
      canTasks,
    }),
  );
  // Fail fast (before the long copy tx) when group links cannot copy.
  if (include.links && !canGroups) {
    const groupLink = await db.query.Link.findFirst({
      columns: { id: true },
      where: {
        organizationId,
        dataRoomId: sourceDataRoomId,
        linkType: "DATAROOM_LINK",
        isArchived: false,
        isActive: true,
        audienceType: "GROUP",
      },
    });
    if (groupLink) {
      throw new ApiError({
        code: "bad_request",
        message:
          "This room has group links that require copying Groups. Upgrade your plan or turn off Links.",
      });
    }
  }
  try {
    const created = await db.transaction(async (tx) => {
      // Lock order row -> name -> cap, matching updateDataroomCore.
      await lockWritableRoomTx(tx, sourceDataRoomId, organizationId);
      await advisoryXactLock(tx, roomNameLockKey(organizationId, name));
      await claimCapTx(tx, organizationId, "datarooms");
      const insideExists = await tx.query.dataRoom.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              sql`lower(btrim(${t.name})) = ${normalizedRoomName(name)}`,
            ),
        },
      });
      if (insideExists) {
        throw new ApiError({
          code: "conflict",
          message: "A data room with this name already exists",
        });
      }
      const liveRoomTags =
        include.settings && source.tags
          ? await lockTagsTx(
              tx,
              organizationId,
              parseTagIdsFromJson(source.tags),
            )
          : null;
      const [createdRoom] = await tx
        .insert(dataRoom)
        .values({
          name,
          organizationId,
          ownerId: userId,
          description: include.settings ? source.description : null,
          enableQA: include.qaEnabled,
          roomOnlyUploads: include.settings ? source.roomOnlyUploads : true,
          tags: liveRoomTags,
          purposeType: include.settings ? source.purposeType : null,
          customPurpose: include.settings ? source.customPurpose : null,
        })
        .returning({ id: dataRoom.id, name: dataRoom.name });
      if (!createdRoom) {
        throw new ApiError({
          code: "internal_server_error",
          message: "Failed to create data room",
        });
      }
      const targetDataRoomId = createdRoom.id;

      // Member exclusions are settings: copy only with include.settings
      // (mirrors description/purpose/tags gating above).
      if (include.settings) {
        const exclusions = await tx.query.dataRoomExcludedMember.findMany({
          columns: { userId: true },
          where: { dataRoomId: sourceDataRoomId },
        });
        if (exclusions.length > 0) {
          await tx.insert(dataRoomExcludedMember).values(
            exclusions.map((row) => ({
              dataRoomId: targetDataRoomId,
              userId: row.userId,
            })),
          );
        }
      }
      let folderIdMap: Record<string, string> = {};
      if (include.structure) {
        const rootFolders = await tx.query.node.findMany({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.dataRoomId, sourceDataRoomId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "FOLDER"),
                eq(t.status, "active"),
                isNull(t.parentId),
              ),
          },
        });
        if (rootFolders.length > 0) {
          const transfer = await transferFoldersDb(
            {
              organizationId,
              sourceDataRoomId,
              targetDataRoomId,
              sourceRootFolderIds: rootFolders.map((f) => f.id),
              targetParentFolderId: null,
              ownerId: userId,
              actorUserId: userId,
              mode: "copy",
              includeDocuments: include.documents,
            },
            tx,
          );
          if (!transfer.ok) {
            throw new ApiError({
              code: "bad_request",
              message: transfer.error,
            });
          }
          folderIdMap = transfer.folderIdMap;
        }
        if (include.documents) {
          const rootDocs = await tx.query.node.findMany({
            columns: { documentId: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.dataRoomId, sourceDataRoomId),
                  eq(t.spaceType, "DATAROOM"),
                  eq(t.nodeType, "DOCUMENT"),
                  eq(t.status, "active"),
                  isNull(t.parentId),
                ),
            },
          });
          if (rootDocs.length > 0) {
            const up = await upsertDocsInFolderTx(tx, {
              organizationId,
              dataRoomId: targetDataRoomId,
              documentIds: rootDocs
                .map((rootDoc) => rootDoc.documentId)
                .filter((id): id is string => Boolean(id)),
              targetFolderId: null,
              tagSourceRoomId: sourceDataRoomId,
            });
            if (!up.ok)
              throw new ApiError({ code: "bad_request", message: up.error });
          }
        }
      }
      const remap: RemapCtx = {
        folderIdMap,
        includeDocuments: include.documents,
      };
      await copyReviewMarkersTx(tx, {
        sourceDataRoomId,
        targetDataRoomId,
        remap,
      });
      let groupIdMap: Record<string, string> = {};
      if (include.groups) {
        groupIdMap = await copyGroupsTx(tx, {
          organizationId,
          sourceDataRoomId,
          targetDataRoomId,
          remap,
        });
      }
      let newLinkIdBySourceId: Record<string, string> = {};
      if (include.links) {
        newLinkIdBySourceId = await copyLinksTx(tx, {
          organizationId,
          sourceDataRoomId,
          targetDataRoomId,
          groupIdMap,
          remap,
          actor: params.scope ? { userId, scope: params.scope } : null,
        });
      }
      let sectionIdMap: Record<string, string> = {};
      if (include.tasks) {
        sectionIdMap = await copyTasksTx(tx, {
          sourceDataRoomId,
          targetDataRoomId,
          actorUserId: userId,
          remap,
        });
      }
      // Re-attach viewer-task sections via the section remap; they live on the
      // link↔section join, outside both copies.
      if (
        include.links &&
        include.tasks &&
        Object.keys(newLinkIdBySourceId).length > 0
      ) {
        const sourceLinkIds = Object.keys(newLinkIdBySourceId);
        const attaches = await tx.query.dataRoomLinkBoardSection.findMany({
          columns: { linkId: true, sectionId: true },
          where: { RAW: (t) => inArray(t.linkId, sourceLinkIds) },
        });
        const bySourceLink = new Map<string, string[]>();
        for (const row of attaches) {
          const mapped = sectionIdMap[row.sectionId];
          if (!mapped) continue;
          const list = bySourceLink.get(row.linkId) ?? [];
          list.push(mapped);
          bySourceLink.set(row.linkId, list);
        }
        for (const [sourceLinkId, sectionIds] of bySourceLink) {
          const newLinkId = newLinkIdBySourceId[sourceLinkId];
          if (!newLinkId) continue;
          const res = await setLinkSections({
            linkId: newLinkId,
            dataRoomId: targetDataRoomId,
            sectionIds,
            tx,
          });
          if (!res.ok) {
            throw new ApiError({ code: "bad_request", message: res.message });
          }
        }
      }
      if (include.qaEnabled) {
        await copyPublishedQaTx(tx, {
          sourceDataRoomId,
          targetDataRoomId,
          actorUserId: userId,
          remap,
        });
      }
      // Build the dispatch inside the tx so the outbox row commits
      // atomically with the room (previously built post-commit; a crash
      // in between lost dataroom.created forever).
      const dispatch = await buildObjectDispatch({
        tx,
        organizationId,
        object: "dataroom",
        action: "created",
        subject: {
          kind: "dataroom",
          id: createdRoom.id,
          name: createdRoom.name,
        },
        userId,
      });
      return { id: createdRoom.id, name: createdRoom.name, dispatch };
    });
    return {
      ok: true,
      id: created.id,
      name: created.name,
      dispatch: created.dispatch,
    };
  } catch (e) {
    // Only deliberate errors (ApiError, plan caps) carry their message.
    if (e instanceof ApiError) return { ok: false, error: e.message };
    console.error("[duplicateRoom] Failed to duplicate dataroom:", e);
    return { ok: false, error: "Failed to duplicate dataroom" };
  }
}
