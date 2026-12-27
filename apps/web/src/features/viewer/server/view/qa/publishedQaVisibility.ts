import "server-only";

import { asc, db, eq, gt, inArray, isNotNull } from "@hvelv/db";
import { dataRoomQuestion } from "@hvelv/db/schema";

import {
  aggregateNodePerms,
  resolveEffectivePerms,
} from "@/features/sharing/server";
import {
  policyHash,
  type LinkPolicy,
} from "@/features/viewer/server/session/resolveSession";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { createLruCache } from "@/lib/lru";

type QaLink = LinkPolicy & {
  id: string;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  groupId: string | null;
  allowDownload: boolean | null;
};

/** Room-wide hidden-id walks are cached briefly, keyed by room, link, group, download
 * policy and link policy hash (permission version). Process-local; group/role changes
 * expire via the TTL. */
const HIDDEN_PUBLISHED_IDS_TTL_MS = 30_000;
const hiddenPublishedIdsCache = createLruCache<string[]>({ max: 100 });

function hiddenPublishedIdsCacheKey(dataroomId: string, link: QaLink): string {
  return [
    dataroomId,
    link.id,
    link.audienceType,
    link.groupId ?? "",
    link.allowDownload === true ? "download" : "no-download",
    policyHash(link),
  ].join(":");
}

export async function hiddenPublishedQuestionIds(params: {
  dataroomId: string;
  link: QaLink;
  /** Judge only this question (a single-thread read), not the whole room. */
  questionId?: string | undefined;
}): Promise<string[]> {
  const { dataroomId, link, questionId } = params;
  const baseConds = [
    eq(dataRoomQuestion.dataRoomId, dataroomId),
    eq(dataRoomQuestion.isPublished, true),
    orAll(
      isNotNull(dataRoomQuestion.nodeId),
      isNotNull(dataRoomQuestion.documentId),
    ),
  ];

  type Targeted = Array<{
    id: string;
    nodeId: string | null;
    documentId: string | null;
  }>;

  const judgeBatch = async (targeted: Targeted): Promise<string[]> => {
    if (targeted.length === 0) return [];

    // A document-only question is judged by the document's placements here.
    const docOnlyIds = [
      ...new Set(
        targeted
          .filter((question) => !question.nodeId && question.documentId)
          .map((question) => question.documentId as string),
      ),
    ];
    const placements =
      docOnlyIds.length > 0
        ? await db.query.node.findMany({
            columns: { id: true, documentId: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.dataRoomId, dataroomId),
                  eq(t.spaceType, "DATAROOM"),
                  eq(t.nodeType, "DOCUMENT"),
                  eq(t.status, "active"),
                  inArray(t.documentId, docOnlyIds),
                ),
            },
          })
        : [];
    const placementsByDoc = new Map<string, string[]>();
    for (const p of placements) {
      if (!p.documentId) continue;
      placementsByDoc.set(p.documentId, [
        ...(placementsByDoc.get(p.documentId) ?? []),
        p.id,
      ]);
    }

    const targetedNodeIds = [
      ...new Set(targeted.flatMap((q) => (q.nodeId ? [q.nodeId] : []))),
    ];
    const activeNodes =
      targetedNodeIds.length > 0
        ? await db.query.node.findMany({
            columns: { id: true },
            where: {
              RAW: (t) =>
                andAll(
                  inArray(t.id, targetedNodeIds),
                  eq(t.dataRoomId, dataroomId),
                  eq(t.spaceType, "DATAROOM"),
                  eq(t.status, "active"),
                ),
            },
          })
        : [];
    const activeNodeIds = new Set(activeNodes.map((n) => n.id));
    const nodeIds = [
      ...new Set([...targetedNodeIds, ...placements.map((p) => p.id)]),
    ];
    const perms = await resolveEffectivePerms(db, {
      dataRoomId: dataroomId,
      nodeIds,
      linkId: link.id,
      audienceType: link.audienceType,
      linkGroupId: link.groupId,
      linkAllowDownload: link.allowDownload === true,
    });

    // A target that left the room has no permission to judge by, but the
    // wording still describes it: withhold it.
    return targeted
      .filter((question) => {
        if (question.nodeId) {
          if (!activeNodeIds.has(question.nodeId)) return true;
          return perms.get(question.nodeId)?.canView !== true;
        }
        const placed = placementsByDoc.get(question.documentId ?? "") ?? [];
        if (placed.length === 0) return true;
        return !aggregateNodePerms(perms, placed).canView;
      })
      .map((question) => question.id);
  };

  if (questionId) {
    const targeted = await db
      .select({
        id: dataRoomQuestion.id,
        nodeId: dataRoomQuestion.nodeId,
        documentId: dataRoomQuestion.documentId,
      })
      .from(dataRoomQuestion)
      .where(andAll(...baseConds, eq(dataRoomQuestion.id, questionId)));
    return judgeBatch(targeted);
  }

  const cacheKey = hiddenPublishedIdsCacheKey(dataroomId, link);
  const cached = hiddenPublishedIdsCache.get(cacheKey);
  if (cached) return cached;

  // Room-wide judging in keyset batches: bounded memory per request
  // instead of materializing every published question at once.
  const BATCH = 500;
  const hidden: string[] = [];
  let cursor: string | null = null;
  for (;;) {
    const batch = await db
      .select({
        id: dataRoomQuestion.id,
        nodeId: dataRoomQuestion.nodeId,
        documentId: dataRoomQuestion.documentId,
      })
      .from(dataRoomQuestion)
      .where(
        andAll(
          ...baseConds,
          ...(cursor ? [gt(dataRoomQuestion.id, cursor)] : []),
        ),
      )
      .orderBy(asc(dataRoomQuestion.id))
      .limit(BATCH);
    if (batch.length === 0) break;
    hidden.push(...(await judgeBatch(batch)));
    cursor = defined(batch[batch.length - 1]).id;
    if (batch.length < BATCH) break;
  }
  hiddenPublishedIdsCache.set(cacheKey, hidden, {
    ttlMs: HIDDEN_PUBLISHED_IDS_TTL_MS,
  });
  return hidden;
}
