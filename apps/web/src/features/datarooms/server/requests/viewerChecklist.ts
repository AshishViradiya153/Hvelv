import "server-only";

import { db, eq, inArray, isNull, ne } from "@hvelv/db";

import {
  effectiveRequestStatus,
  requiredProgress,
  type ChecklistAction,
  type ChecklistEntry,
  type ViewerChecklist,
} from "@/features/datarooms/schemas/requests";
import { linkSectionIds } from "@/features/datarooms/server/requests/linkSections";
import { loadDocEnforcementFlags } from "@/features/sharing/server";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";

function mapAction(
  action:
    | {
        type: string;
        linkName: string | null;
        linkUrl: string | null;
        documentId: string | null;
        uploadNodeId: string | null;
        document?: { id: string; name: string } | null | undefined;
      }
    | undefined,
): ChecklistAction {
  if (!action) return { type: "NONE" };
  if (action.type === "LINK" && action.linkUrl?.trim()) {
    return {
      type: "LINK",
      linkName: action.linkName?.trim() || "Open link",
      linkUrl: action.linkUrl.trim(),
    };
  }
  if (action.type === "FILE_DOWNLOAD" && action.documentId) {
    return {
      type: "FILE_DOWNLOAD",
      documentId: action.documentId,
      documentName: action.document?.name ?? "Download",
    };
  }
  if (action.type === "FILE_UPLOAD") {
    return {
      type: "FILE_UPLOAD",
      uploadNodeId: action.uploadNodeId ?? null,
    };
  }
  return { type: "NONE" };
}

export async function loadChecklist(input: {
  organizationId: string;
  dataRoomId: string;
  linkId: string;
  viewerId: string;
}): Promise<ViewerChecklist> {
  const sectionIds = await linkSectionIds(input.linkId);
  if (sectionIds.length === 0) {
    return { items: [], requiredTotal: 0, requiredDone: 0 };
  }

  const sectionOrder = await db.query.dataRoomBoardSection.findMany({
    columns: { id: true, orderIndex: true },
    where: {
      RAW: (t) => inArray(t.id, sectionIds),
    },
  });
  const sectionRank = new Map(
    sectionOrder.map((s) => [s.id, s.orderIndex] as const),
  );

  const items = await db.query.dataRoomBoardItem.findMany({
    columns: {
      id: true,
      title: true,
      description: true,
      status: true,
      startAt: true,
      dueAt: true,
      requestStatus: true,
      sectionId: true,
      orderIndex: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, input.dataRoomId),
          isNull(t.parentItemId),
          isNull(t.archivedAt),
          ne(t.status, "CANCELLED"),
          inArray(t.sectionId, sectionIds),
        ),
    },
    with: {
      dataRoomBoardSection: {
        columns: { id: true, name: true },
      },
      dataRoomBoardItemActions: {
        columns: {
          type: true,
          linkName: true,
          linkUrl: true,
          documentId: true,
          uploadNodeId: true,
        },
        limit: 1,
        with: {
          document: {
            columns: { id: true, name: true, downloadOnly: true },
          },
        },
      },
      dataRoomBoardItemSubmissions: {
        columns: {
          id: true,
          documentId: true,
          status: true,
          rejectionReason: true,
          createdAt: true,
        },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.linkId, input.linkId),
              eq(t.viewerId, input.viewerId),
              ne(t.status, "SUPERSEDED"),
            ),
        },
        orderBy: (t, { sql, desc }) => [
          // Locked (pending/approved) rows first: reopen flips an old row
          // back to pending without bumping createdAt, so a plain recency
          // sort could hide it behind 8 newer rejected rows.
          sql`CASE WHEN ${t.status} IN ('PENDING_REVIEW', 'APPROVED') THEN 0 ELSE 1 END`,
          desc(t.createdAt),
          desc(t.id),
        ],
        limit: 8,
        with: {
          document: {
            columns: { id: true, name: true },
          },
        },
      },
    },
  });

  const link = await db.query.Link.findFirst({
    columns: {
      audienceType: true,
      groupId: true,
      allowDownload: true,
    },
    where: {
      id: input.linkId,
      organizationId: input.organizationId,
      dataRoomId: input.dataRoomId,
    },
  });
  const actionDocumentIds = [
    ...new Set(
      items
        .flatMap((item) => item.dataRoomBoardItemActions)
        .map((action) => action.documentId)
        .filter((id) => id !== null),
    ),
  ];
  const actionDocuments =
    actionDocumentIds.length === 0
      ? []
      : await db.query.document.findMany({
          columns: { id: true, downloadOnly: true },
          where: { id: { in: actionDocumentIds } },
        });
  const documentById = new Map(
    actionDocuments.map((document) => [document.id, document]),
  );
  const enforcementById = new Map<
    string,
    Awaited<ReturnType<typeof loadDocEnforcementFlags>>
  >();
  await mapWithConcurrency(actionDocumentIds, 8, async (documentId) => {
    const document = documentById.get(documentId);
    if (!link || !document) return;
    enforcementById.set(
      documentId,
      await loadDocEnforcementFlags(db, {
        dataRoomId: input.dataRoomId,
        documentId,
        linkId: input.linkId,
        audienceType: link.audienceType,
        groupId: link.audienceType === "GROUP" ? link.groupId : null,
        linkAllowDownload: link.allowDownload === true,
        downloadOnly: document.downloadOnly,
        organizationId: input.organizationId,
        viewerId: input.viewerId,
      }),
    );
  });
  const canDownload = (documentId: string): boolean => {
    if (!link) return false;
    const flags = enforcementById.get(documentId);
    return Boolean(
      flags?.placed && flags.effective.canView && flags.effective.canDownload,
    );
  };

  const entries: ChecklistEntry[] = [];

  for (const item of items) {
    let action = mapAction(item.dataRoomBoardItemActions[0]);
    if (action.type === "FILE_DOWNLOAD" && !canDownload(action.documentId)) {
      action = { type: "NONE" };
    }
    const requestStatus = effectiveRequestStatus(item.requestStatus);
    const section = item.dataRoomBoardSection;
    const rows =
      action.type === "FILE_UPLOAD" ? item.dataRoomBoardItemSubmissions : [];
    // Locked (pending/approved) wins over newer rejected rows: reopen
    // flips an old row back to pending without bumping createdAt.
    const sub =
      rows.find(
        (r) => r.status === "PENDING_REVIEW" || r.status === "APPROVED",
      ) ??
      rows[0] ??
      null;

    entries.push({
      id: item.id,
      title: item.title,
      description: item.description,
      status: item.status,
      startAt: item.startAt?.toISOString() ?? null,
      dueAt: item.dueAt?.toISOString() ?? null,
      requestStatus,
      sectionId: item.sectionId,
      sectionName: section?.name ?? null,
      orderIndex: item.orderIndex,
      action,
      latestSubmission: sub
        ? {
            id: sub.id,
            documentId: sub.documentId,
            documentName: sub.document.name,
            status: sub.status,
            rejectionReason: sub.rejectionReason,
            createdAt: sub.createdAt.toISOString(),
          }
        : null,
    });
  }

  entries.sort((a, b) => {
    const ra = sectionRank.get(a.sectionId ?? "") ?? 0;
    const rb = sectionRank.get(b.sectionId ?? "") ?? 0;
    if (ra !== rb) return ra - rb;
    if (a.orderIndex !== b.orderIndex)
      return a.orderIndex < b.orderIndex ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const { total, done } = requiredProgress(entries);
  return {
    items: entries,
    requiredTotal: total,
    requiredDone: done,
  };
}
