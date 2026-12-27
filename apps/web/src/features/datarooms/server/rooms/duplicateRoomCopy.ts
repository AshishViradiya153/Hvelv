import { defined } from "@/lib/defined";

import "server-only";

import { nanoid } from "nanoid";

import { eq, exists, inArray, isNotNull, sql, type TxClient } from "@hvelv/db";
import {
  createId,
  CustomField,
  dataRoomAnswer,
  dataRoomBoardItem,
  dataRoomBoardItemAction,
  dataRoomBoardItemAssignee,
  dataRoomBoardSection,
  dataRoomQuestion,
  LinkTag,
  node,
  ViewerGroup,
  ViewerGroupMembership,
} from "@hvelv/db/schema";

import {
  duplicateLinkCore,
  type ClonePermissionRow,
} from "@/features/links/server";
import {
  seedPendingHidesForLinks,
  writeNodePermissions,
} from "@/features/sharing/server";
import { lockTagsTx } from "@/features/tags/server";
import { ApiError } from "@/lib/api/errors";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

export type RemapCtx = {
  folderIdMap: Record<string, string>;
  includeDocuments: boolean;
};

function remapId(
  map: Record<string, string>,
  id: string | null | undefined,
): string | null {
  if (id == null) return null;
  return map[id] ?? null;
}

function remapDocumentId(
  ctx: RemapCtx,
  documentId: string | null | undefined,
): string | null {
  // Keep target id even when docs aren't copied: unmapped docs stay hidden.
  void ctx;
  if (documentId == null) return null;
  return documentId;
}
/** Unreviewed visitor uploads stay unreviewed in the copy. Runs before the
 *  links are copied, which then take the matching hides. */
export async function copyReviewMarkersTx(
  tx: TxClient,
  params: {
    sourceDataRoomId: string;
    targetDataRoomId: string;
    remap: RemapCtx;
  },
): Promise<void> {
  const { sourceDataRoomId, targetDataRoomId, remap } = params;
  const pending = await tx.query.node.findMany({
    columns: {
      id: true,
      nodeType: true,
      documentId: true,
      pendingReview: true,
    },
    where: {
      RAW: (t) =>
        andAll(eq(t.dataRoomId, sourceDataRoomId), isNotNull(t.pendingReview)),
    },
  });
  const docState = new Map<string, "NEW" | "UPDATED">();
  for (const row of pending) {
    if (!row.pendingReview) continue;
    if (row.nodeType === "FOLDER") {
      const targetId = remapId(remap.folderIdMap, row.id);
      if (targetId) {
        await tx
          .update(node)
          .set({ pendingReview: row.pendingReview })
          .where(eq(node.id, targetId));
      }
    } else if (row.documentId && remapDocumentId(remap, row.documentId)) {
      docState.set(row.documentId, row.pendingReview);
    }
  }
  for (const state of ["NEW", "UPDATED"] as const) {
    const documentIds = [...docState].flatMap(([id, s]) =>
      s === state ? [id] : [],
    );
    if (documentIds.length === 0) continue;
    await tx
      .update(node)
      .set({ pendingReview: state })
      .where(
        andAll(
          eq(node.dataRoomId, targetDataRoomId),
          eq(node.nodeType, "DOCUMENT"),
          inArray(node.documentId, documentIds),
        ),
      );
  }
}

export async function copyGroupsTx(
  tx: TxClient,
  params: {
    organizationId: string;
    sourceDataRoomId: string;
    targetDataRoomId: string;
    remap: RemapCtx;
  },
): Promise<Record<string, string>> {
  const { organizationId, sourceDataRoomId, targetDataRoomId, remap } = params;
  const sourceGroups = await tx.query.ViewerGroup.findMany({
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          eq(t.dataRoomId, sourceDataRoomId),
        ),
    },
    with: {
      ViewerGroupMemberships: {
        columns: { viewerId: true },
      },
    },
  });
  const groupIdMap: Record<string, string> = {};
  // Hoisted: one permission read for all groups instead of one per group.
  const sourceGroupIds = sourceGroups.map((group) => group.id);
  const allSourcePerms =
    sourceGroupIds.length > 0
      ? await tx.query.nodePermission.findMany({
          columns: {
            groupId: true,
            nodeId: true,
            canView: true,
            canDownload: true,
          },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.ownerType, "GROUP"),
                inArray(t.groupId, sourceGroupIds),
              ),
          },
          with: {
            node: {
              columns: { id: true, nodeType: true, documentId: true },
            },
          },
        })
      : [];
  const permsByGroup = new Map<string, typeof allSourcePerms>();
  for (const perm of allSourcePerms) {
    if (!perm.groupId) continue;
    const list = permsByGroup.get(perm.groupId) ?? [];
    list.push(perm);
    permsByGroup.set(perm.groupId, list);
  }
  // Hoisted: one target-node read for every remapped document at once.
  const allRemappedDocIds = [
    ...new Set(
      allSourcePerms
        .filter(
          (allSourcePerm) =>
            allSourcePerm.node.nodeType === "DOCUMENT" &&
            allSourcePerm.node.documentId,
        )
        .map((p) => remapDocumentId(remap, p.node.documentId))
        .filter((id): id is string => !!id),
    ),
  ];
  const allTargetDocNodes =
    allRemappedDocIds.length > 0
      ? await tx.query.node.findMany({
          columns: { id: true, documentId: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.dataRoomId, targetDataRoomId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "DOCUMENT"),
                eq(t.status, "active"),
                inArray(t.documentId, allRemappedDocIds),
              ),
          },
        })
      : [];
  const targetNodesByDoc = new Map<string, string[]>();
  for (const n of allTargetDocNodes) {
    if (!n.documentId) continue;
    const list = targetNodesByDoc.get(n.documentId) ?? [];
    list.push(n.id);
    targetNodesByDoc.set(n.documentId, list);
  }
  const liveGroupTagIds = new Set(
    await lockTagsTx(
      tx,
      organizationId,
      sourceGroups.flatMap((g) => parseTagIdsFromJson(g.tags)),
    ),
  );
  for (const group of sourceGroups) {
    const [created] = await tx
      .insert(ViewerGroup)
      .values({
        name: group.name,
        description: group.description,
        dataRoomId: targetDataRoomId,
        organizationId,
        allowForEveryone: group.allowForEveryone,
        enableAllowList: group.enableAllowList,
        allowList: group.allowList,
        tags: group.tags
          ? parseTagIdsFromJson(group.tags).filter((id) =>
              liveGroupTagIds.has(id),
            )
          : group.tags,
        archivedAt: group.archivedAt,
      })
      .returning({ id: ViewerGroup.id });
    if (!created) continue;
    groupIdMap[group.id] = created.id;
    const memberships = group.ViewerGroupMemberships;
    if (memberships.length > 0) {
      const MEMBER_CHUNK = 500;
      const mapped = memberships.map((membership) => ({
        groupId: created.id,
        viewerId: membership.viewerId,
      }));
      for (const chunk of chunkArray(mapped, MEMBER_CHUNK)) {
        await tx.insert(ViewerGroupMembership).values(chunk);
      }
    }
    const sourcePerms = permsByGroup.get(group.id) ?? [];
    // Remap source node ids into the target room: folders by identity map,
    // documents by remapped document id fanned out to the new placements.
    const remappedOps: Array<{
      nodeIds: string[];
      canView: boolean;
      canDownload: boolean;
    }> = [];
    for (const p of sourcePerms) {
      const nodeType = p.node.nodeType;
      if (nodeType === "FOLDER") {
        const targetId = remapId(remap.folderIdMap, p.nodeId);
        if (targetId) {
          remappedOps.push({
            nodeIds: [targetId],
            canView: p.canView,
            canDownload: p.canDownload,
          });
        }
      } else if (nodeType === "DOCUMENT" && p.node.documentId) {
        const newDocId = remapDocumentId(remap, p.node.documentId);
        const targetIds = newDocId
          ? (targetNodesByDoc.get(newDocId) ?? [])
          : [];
        if (targetIds.length > 0) {
          remappedOps.push({
            nodeIds: targetIds,
            canView: p.canView,
            canDownload: p.canDownload,
          });
        }
      }
    }
    if (remappedOps.length > 0) {
      await writeNodePermissions(
        tx,
        { ownerType: "GROUP", groupId: created.id },
        remappedOps,
      );
    }
  }
  return groupIdMap;
}

export async function copyLinksTx(
  tx: TxClient,
  params: {
    organizationId: string;
    sourceDataRoomId: string;
    targetDataRoomId: string;
    groupIdMap: Record<string, string>;
    remap: RemapCtx;
    actor: {
      userId: string;
      scope: "ALL" | "SHARED";
    } | null;
  },
): Promise<Record<string, string>> {
  const {
    organizationId,
    sourceDataRoomId,
    targetDataRoomId,
    groupIdMap,
    remap,
  } = params;
  const sourceLinks = await tx.query.Link.findMany({
    where: {
      organizationId,
      dataRoomId: sourceDataRoomId,
      linkType: "DATAROOM_LINK",
      isArchived: false,
      isActive: true,
    },
    with: {
      LinkTags: { columns: { tagId: true } },
      CustomFields: { orderBy: { orderIndex: "asc" } },
    },
  });
  const remapFolder = (folderId: string | null) =>
    remapId(remap.folderIdMap, folderId);
  const remapDocument = (documentId: string | null) =>
    remapDocumentId(remap, documentId);
  const linkedGroupIds = [
    ...new Set(
      sourceLinks
        .map((link) => link.groupId)
        .filter((id): id is string => id != null && !groupIdMap[id]),
    ),
  ];
  const orgGroups =
    linkedGroupIds.length > 0
      ? await tx.query.ViewerGroup.findMany({
          columns: { id: true, dataRoomId: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.organizationId, organizationId),
                inArray(t.id, linkedGroupIds),
              ),
          },
        })
      : [];
  const linkedGroupMap: Record<string, string> = { ...groupIdMap };
  for (const group of orgGroups) {
    if (group.dataRoomId === null) linkedGroupMap[group.id] = group.id;
  }
  // Dynamic barrel imports: static ones cycle through links/auth at
  // module init (same workaround as linkDuplicate's sharing import).
  const { lockedPlanFeatures } = await import("@/features/billing/server");
  const { bumpDocumentLinkCounts } =
    await import("@/features/documents/server");
  // Preload once; per-link core reuses via overrides.
  const lockedFeatures = await lockedPlanFeatures(organizationId);
  const sourceLinkIds = sourceLinks.map((l) => l.id);
  const allPermissions =
    sourceLinkIds.length > 0
      ? await tx.query.nodePermission.findMany({
          columns: {
            linkId: true,
            nodeId: true,
            canView: true,
            canDownload: true,
            pendingReview: true,
          },
          where: { ownerType: "LINK", linkId: { in: sourceLinkIds } },
          with: {
            node: {
              columns: { id: true, nodeType: true, documentId: true },
            },
          },
        })
      : [];
  const permissionsByLink = new Map<string, ClonePermissionRow[]>();
  for (const perm of allPermissions) {
    const key = perm.linkId ?? "";
    const list = permissionsByLink.get(key) ?? [];
    list.push(perm);
    permissionsByLink.set(key, list);
  }
  const remappedDocIdsUnion = [
    ...new Set(
      allPermissions
        .filter((p) => p.node.nodeType === "DOCUMENT" && p.node.documentId)
        .map((p) => remapDocument(p.node.documentId))
        .filter((id): id is string => !!id),
    ),
  ];
  const sharedTargetNodesByDoc = new Map<string, string[]>();
  if (remappedDocIdsUnion.length > 0) {
    const targetDocNodes = await tx.query.node.findMany({
      columns: { id: true, documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, targetDataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            inArray(t.documentId, remappedDocIdsUnion),
          ),
      },
    });
    for (const n of targetDocNodes) {
      if (!n.documentId) continue;
      const list = sharedTargetNodesByDoc.get(n.documentId) ?? [];
      list.push(n.id);
      sharedTargetNodesByDoc.set(n.documentId, list);
    }
  }
  const allTagIds = [
    ...new Set(sourceLinks.flatMap((l) => l.LinkTags.map((lt) => lt.tagId))),
  ];
  const validTagIds = new Set(
    allTagIds.length > 0 ? await lockTagsTx(tx, organizationId, allTagIds) : [],
  );

  const newLinkIdBySourceId: Record<string, string> = {};
  const createdLinks: Array<{
    id: string;
    documentId: string | null;
    agreementDocumentId: string | null;
  }> = [];
  const tagRows: Array<{ linkId: string; tagId: string }> = [];
  const customFieldRows: Array<{
    linkId: string;
    type: (typeof sourceLinks)[number]["CustomFields"][number]["type"];
    identifier: string;
    label: string;
    placeholder: string | null;
    required: boolean;
    options: string[];
    orderIndex: number;
  }> = [];
  for (const link of sourceLinks) {
    const newGroupId =
      link.groupId != null ? (linkedGroupMap[link.groupId] ?? null) : null;
    if (link.audienceType === "GROUP" && newGroupId === null) {
      throw new ApiError({
        code: "bad_request",
        message:
          "This dataroom has a group link whose group is no longer available. Reassign that link before duplicating the dataroom.",
      });
    }
    const created = await duplicateLinkCore(
      tx,
      {
        ...link,
        groupId: newGroupId,
        tags: link.LinkTags,
        customFields: link.CustomFields.map((field) => ({
          type: field.type,
          identifier: field.identifier,
          label: field.label,
          placeholder: field.placeholder,
          required: field.required,
          options: field.options ?? [],
        })),
      },
      organizationId,
      params.actor,
      {
        dataRoomId: targetDataRoomId,
        groupId: newGroupId,
        documentId: remapDocument(link.documentId),
        fileRequestDataRoomNodeId: remapFolder(link.fileRequestDataRoomNodeId),
        key: nanoid(10).toLowerCase(),
        remapFolderId: remapFolder,
        remapDocumentId: remapDocument,
        lockedFeatures,
        skipCounters: true,
        skipPendingHides: true,
        validTagIds,
        skipTagsInsert: true,
        skipCustomFieldsInsert: true,
        existingPermissions: permissionsByLink.get(link.id) ?? [],
        targetNodesByDoc: sharedTargetNodesByDoc,
      },
    );
    newLinkIdBySourceId[link.id] = created.id;
    createdLinks.push(created);
    for (const lt of link.LinkTags) {
      if (validTagIds.has(lt.tagId)) {
        tagRows.push({ linkId: created.id, tagId: lt.tagId });
      }
    }
    link.CustomFields.forEach((field, index) => {
      customFieldRows.push({
        linkId: created.id,
        type: field.type,
        identifier: field.identifier,
        label: field.label,
        placeholder: field.placeholder,
        required: field.required,
        options: field.options ?? [],
        orderIndex: index,
      });
    });
  }

  // Aggregated post-loop writes (one statement each, same tx).
  const counterDeltas = new Map<string, number>();
  for (const created of createdLinks) {
    if (created.documentId) {
      counterDeltas.set(
        created.documentId,
        (counterDeltas.get(created.documentId) ?? 0) + 1,
      );
    }
    if (
      created.agreementDocumentId &&
      created.agreementDocumentId !== created.documentId
    ) {
      counterDeltas.set(
        created.agreementDocumentId,
        (counterDeltas.get(created.agreementDocumentId) ?? 0) + 1,
      );
    }
  }
  if (counterDeltas.size > 0) {
    await bumpDocumentLinkCounts(tx, counterDeltas, organizationId);
  }
  if (tagRows.length > 0) {
    await tx.insert(LinkTag).values(tagRows);
  }
  if (customFieldRows.length > 0) {
    await tx.insert(CustomField).values(customFieldRows);
  }
  await seedPendingHidesForLinks(tx, {
    linkIds: createdLinks.map((l) => l.id),
    dataRoomId: targetDataRoomId,
  });
  return newLinkIdBySourceId;
}

export async function copyPublishedQaTx(
  tx: TxClient,
  params: {
    sourceDataRoomId: string;
    targetDataRoomId: string;
    actorUserId: string;
    remap: RemapCtx;
  },
): Promise<void> {
  const { sourceDataRoomId, targetDataRoomId, actorUserId, remap } = params;
  const questions = await tx.query.dataRoomQuestion.findMany({
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, sourceDataRoomId),
          eq(t.isPublished, true),
          exists(
            tx
              .select({ one: sql`1` })
              .from(dataRoomAnswer)
              .where(
                andAll(
                  eq(dataRoomAnswer.questionId, t.id),
                  eq(dataRoomAnswer.status, "PUBLISHED"),
                ),
              ),
          ),
        ),
    },
    with: {
      dataRoomAnswers: {
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  // Ids are assigned here so questions and answers go in as two bulk inserts.
  const copies = questions
    .filter((question) => question.dataRoomAnswers.length > 0)
    .map((q) => ({ id: createId(), source: q }));
  if (copies.length === 0) return;
  await tx.insert(dataRoomQuestion).values(
    copies.map(({ id, source: q }) => {
      const mappedNodeId = remapId(remap.folderIdMap, q.nodeId);
      // A question pinned to a document NODE whose placement did not
      // remap must not widen to document-level visibility in the copy.
      const copiedDocumentId =
        q.nodeId && !mappedNodeId ? null : remapDocumentId(remap, q.documentId);
      return {
        id,
        dataRoomId: targetDataRoomId,
        question: q.question,
        documentId: copiedDocumentId,
        nodeId: mappedNodeId,
        viewerId: null,
        userId: q.userId ?? actorUserId,
        linkId: null,
        status: q.status,
        priority: q.priority,
        isPublished: true,
        publishedAt: q.publishedAt ?? new Date(),
        publishedById: q.publishedById ?? actorUserId,
        assignedToId: q.assignedToId,
        answeredAt: q.answeredAt,
        closedAt: q.closedAt,
      };
    }),
  );
  await tx.insert(dataRoomAnswer).values(
    copies.flatMap(({ id, source: q }) =>
      q.dataRoomAnswers.map((a) => ({
        questionId: id,
        answer: a.answer,
        userId: a.userId ?? actorUserId,
        status: "PUBLISHED" as const,
        publishedAt: a.publishedAt ?? new Date(),
      })),
    ),
  );
}

function groupBoardItemsByDepth<
  T extends {
    id: string;
    parentItemId: string | null;
    orderIndex: string;
  },
>(items: T[]): Map<number, T[]> {
  const byId = new Map(items.map((item) => [item.id, item]));
  const depthMemo = new Map<string, number>();
  const visiting = new Set<string>();
  const depthOf = (id: string): number => {
    const cached = depthMemo.get(id);
    if (cached != null) return cached;
    if (visiting.has(id)) return 0;
    const item = byId.get(id);
    const parentId = item?.parentItemId;
    if (!parentId || !byId.has(parentId)) {
      depthMemo.set(id, 0);
      return 0;
    }
    visiting.add(id);
    const depth = 1 + depthOf(parentId);
    visiting.delete(id);
    depthMemo.set(id, depth);
    return depth;
  };
  const buckets = new Map<number, T[]>();
  for (const item of items) {
    const depth = depthOf(item.id);
    const bucket = buckets.get(depth);
    if (bucket) bucket.push(item);
    else buckets.set(depth, [item]);
  }
  for (const bucket of buckets.values()) {
    // Byte order to match the COLLATE "C" read path (ASCII FI keys).
    bucket.sort(
      (a, b) =>
        (a.orderIndex < b.orderIndex
          ? -1
          : a.orderIndex > b.orderIndex
            ? 1
            : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  }
  return buckets;
}

export async function copyTasksTx(
  tx: TxClient,
  params: {
    sourceDataRoomId: string;
    targetDataRoomId: string;
    actorUserId: string;
    remap: RemapCtx;
  },
): Promise<Record<string, string>> {
  const { sourceDataRoomId, targetDataRoomId, actorUserId, remap } = params;
  const sections = await tx.query.dataRoomBoardSection.findMany({
    where: { dataRoomId: sourceDataRoomId },
    orderBy: { orderIndex: "asc" },
  });
  const sectionIdMap: Record<string, string> = Object.fromEntries(
    sections.map((section) => [section.id, createId()]),
  );
  if (sections.length > 0) {
    await tx.insert(dataRoomBoardSection).values(
      sections.map((section) => ({
        id: defined(sectionIdMap[section.id]),
        dataRoomId: targetDataRoomId,
        name: section.name,
        description: section.description,
        orderIndex: section.orderIndex,
      })),
    );
  }
  const items = await tx.query.dataRoomBoardItem.findMany({
    // Buckets below re-sort in byte order; insertion order is irrelevant.
    where: { dataRoomId: sourceDataRoomId },
    with: {
      dataRoomBoardItemActions: true,
      dataRoomBoardItemAssignees: {
        columns: { userId: true },
      },
    },
  });
  const itemIdMap: Record<string, string> = Object.fromEntries(
    items.map((item) => [item.id, createId()]),
  );
  const newId = (item: { id: string }) => defined(itemIdMap[item.id]);
  // One insert per depth level: parents always exist before their children.
  const bucketsByDepth = groupBoardItemsByDepth(items);
  const depths = [...bucketsByDepth.keys()].toSorted((a, b) => a - b);
  for (const depth of depths) {
    const batch = defined(bucketsByDepth.get(depth));
    await tx.insert(dataRoomBoardItem).values(
      batch.map((item) => ({
        id: newId(item),
        dataRoomId: targetDataRoomId,
        sectionId:
          item.sectionId != null
            ? (sectionIdMap[item.sectionId] ?? null)
            : null,
        // Copies carry no submissions, so terminal axes must reset or the
        // copy is firm-closed with no way to satisfy it (single-item
        // duplicate drops requestStatus the same way).
        status:
          item.status === "CANCELLED"
            ? ("CANCELLED" as const)
            : ("OPEN" as const),
        requestStatus:
          item.dataRoomBoardItemActions[0]?.type === "FILE_UPLOAD"
            ? ("REQUESTED" as const)
            : null,
        parentItemId:
          item.parentItemId != null
            ? (itemIdMap[item.parentItemId] ?? null)
            : null,
        title: item.title,
        description: item.description,
        startAt: item.startAt,
        dueAt: item.dueAt,
        createdByUserId: actorUserId,
        orderIndex: item.orderIndex,
        completedAt: item.status === "CANCELLED" ? item.completedAt : null,
        archivedAt: item.archivedAt,
      })),
    );
  }
  const assignees = items.flatMap((item) =>
    item.dataRoomBoardItemAssignees.map((a) => ({
      itemId: newId(item),
      userId: a.userId,
    })),
  );
  if (assignees.length > 0) {
    await tx.insert(dataRoomBoardItemAssignee).values(assignees);
  }
  const actions = items.flatMap((item) => {
    const action = item.dataRoomBoardItemActions[0];
    return action
      ? [
          {
            itemId: newId(item),
            type: action.type,
            linkName: action.linkName,
            linkUrl: action.linkUrl,
            documentId: remapDocumentId(remap, action.documentId),
            uploadNodeId: remapId(remap.folderIdMap, action.uploadNodeId),
          },
        ]
      : [];
  });
  if (actions.length > 0) {
    await tx.insert(dataRoomBoardItemAction).values(actions);
  }
  return sectionIdMap;
}

export type RoomCopy =
  | {
      ok: true;
      id: string;
      name: string;
      dispatch: Dispatch | null;
    }
  | {
      ok: false;
      error: string;
    };
