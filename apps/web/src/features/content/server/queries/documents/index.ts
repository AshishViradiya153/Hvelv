import "server-only";

import { db, fk, relatedCount, sql } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import { loadDocDatarooms } from "@/features/content/server/queries/documents/docListHydrate";
import { docProcessing } from "@/features/content/server/queries/documents/docListShared";
import type { RoomVisibilityActor } from "@/lib/api/roomExclusion";
import type { DocumentDetail } from "@/lib/types/content";

export type { DocumentDetail } from "@/lib/types/content";

interface DocQuery {
  documentId: string;
  organizationId: string;
  /** Actor for PERSONAL placement selection (detail page tag target). */
  userId?: string | undefined;
  /** Room-visibility actor for the datarooms chips; omit only for trusted
   * internal callers that already authorized the document. */
  roomActor?: RoomVisibilityActor | undefined;
}

export async function getDocument(
  params: DocQuery,
): Promise<DocumentDetail | null> {
  const row = await db.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      description: true,
      type: true,
      contentType: true,
      createdAt: true,
      pageCount: true,
      fileSize: true,
      downloadOnly: true,
      viewOrientation: true,
      metadata: true,
      isAgreement: true,
      isArchived: true,
      ownerId: true,
      rowVersion: true,
    },
    where: {
      id: params.documentId,
      organizationId: params.organizationId,
      status: "active",
    },
    with: {
      nodes: {
        columns: {
          id: true,
          dataRoomId: true,
          parentId: true,
          spaceType: true,
          ownerId: true,
        },
        where: {
          status: "active",
        },
        with: {
          dataRoom: {
            columns: {
              id: true,
              name: true,
            },
          },
        },
      },
      DocumentVersions: {
        columns: {
          id: true,
          versionNumber: true,
          processingStatus: true,
          processingAttempts: true,
          hasPages: true,
          pageCount: true,
        },
        where: { isPrimary: true },
        limit: 1,
      },
    },
    extras: {
      // Links that require viewers to accept this agreement before viewing
      // linked content.
      agreementLinksCount: (t) =>
        relatedCount(
          Link,
          sql`${fk(Link.documentId)} = ${t.id}
              and ${fk(Link.enableAgreement)} = true
              and ${fk(Link.agreementDocumentId)} is not null`,
        ),
    },
  });

  if (!row) {
    return null;
  }

  const processing = docProcessing({
    type: row.type,
    contentType: row.contentType,
    versions: row.DocumentVersions,
  });

  const libraryPlacement = row.nodes.find((n) => n.spaceType === "LIBRARY");
  // Personal fallback only ever selects the actor's own placement, and
  // tagIds derive from the same placement nodeId points at.
  const selectedPlacement =
    libraryPlacement ??
    (params.userId
      ? row.nodes.find(
          (n) => n.spaceType === "PERSONAL" && n.ownerId === params.userId,
        )
      : undefined);
  const selectedPlacementId = selectedPlacement?.id ?? null;
  const { getNodeTagIdsByNode } =
    await import("@/features/content/server/nodes/service/helpers/queries");
  const tagIdsByNode = selectedPlacementId
    ? await getNodeTagIdsByNode(db, [selectedPlacementId])
    : new Map<string, string[]>();

  return {
    id: row.id,
    nodeId: selectedPlacementId,
    name: row.name,
    description: row.description,
    type: row.type,
    contentType: row.contentType,
    createdAt: row.createdAt,
    pageCount: row.pageCount,
    fileSize: row.fileSize,
    downloadOnly: row.downloadOnly,
    viewOrientation: row.viewOrientation,
    metadata: row.metadata,
    isAgreement: row.isAgreement,
    isArchived: row.isArchived,
    rowVersion: row.rowVersion,
    agreementLinksCount: Number(row.agreementLinksCount),
    libraryVisible: row.nodes.some((n) => n.spaceType === "LIBRARY"),
    parentId: libraryPlacement?.parentId ?? null,
    tagIds: selectedPlacementId
      ? (tagIdsByNode.get(selectedPlacementId) ?? [])
      : [],
    datarooms:
      (
        await loadDocDatarooms(
          [row.id],
          "active",
          params.organizationId,
          params.roomActor,
        )
      ).get(row.id) ?? [],
    versions: row.DocumentVersions.map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
    })),
    processing,
  };
}
