import "server-only";

import { db, sql } from "@hvelv/db";

import { sqlTextList } from "@/lib/utils/sql";

export type FolderCrumb = {
  id: string;
  name: string;
};
export type VisitUpload = {
  documentId: string;
  name: string;
  folderCrumbs: FolderCrumb[];
  dataRoomId: string | null;
  type: string | null;
  contentType: string | null;
  uploadedAt: Date;
  uploadedByEmail: string | null;
};
type UploadFolderPlacement = {
  folderCrumbs: FolderCrumb[];
  dataRoomId: string | null;
};
const EMPTY_PLACEMENT: UploadFolderPlacement = {
  folderCrumbs: [],
  dataRoomId: null,
};
export function withUploadPlacement<
  T extends {
    id: string;
  },
>(
  row: T,
  paths: Map<string, UploadFolderPlacement>,
): T & UploadFolderPlacement {
  return { ...row, ...(paths.get(row.id) ?? EMPTY_PLACEMENT) };
}
export type UploadDocRow = {
  id: string;
  sourceViewId: string | null;
  createdAt: Date;
  name: string;
  type: string | null;
  contentType: string | null;
} & Partial<UploadFolderPlacement>;
const MAX_FOLDER_DEPTH = 64;
export function toVisitUpload(
  row: {
    id: string;
    name: string;
    type: string | null;
    contentType: string | null;
    createdAt: Date;
    folderCrumbs?: FolderCrumb[] | undefined;
    dataRoomId?: string | null | undefined;
  },
  uploadedByEmail: string | null,
): VisitUpload {
  return {
    documentId: row.id,
    name: row.name,
    folderCrumbs: row.folderCrumbs ?? [],
    dataRoomId: row.dataRoomId ?? null,
    type: row.type,
    contentType: row.contentType,
    uploadedAt: row.createdAt,
    uploadedByEmail,
  };
}
function crumbsRootFirst(
  parts:
    | Array<{
        id: string;
        name: string;
        depth: number;
      }>
    | undefined,
): FolderCrumb[] {
  if (!parts || parts.length === 0) return [];
  return [...parts]
    .sort((a, b) => b.depth - a.depth)
    .map((part) => ({ id: part.id, name: part.name }));
}
export async function folderPathsForDocuments(
  organizationId: string,
  documentIds: string[],
): Promise<Map<string, UploadFolderPlacement>> {
  const paths = new Map<string, UploadFolderPlacement>();
  if (documentIds.length === 0) return paths;
  const result = await db.execute<{
    documentId: string;
    dataRoomId: string | null;
    ancestorId: string | null;
    name: string | null;
    depth: number | null;
  }>(sql`
    WITH RECURSIVE placements AS (
      SELECT DISTINCT ON ("documentId")
        "documentId",
        "parentId",
        "dataRoomId"
      FROM node
      WHERE "organizationId" = ${organizationId}
        AND "documentId" IN (${sqlTextList(documentIds)})
        AND "nodeType" = 'DOCUMENT'
        AND "status" = 'active'
      ORDER BY "documentId",
        CASE "spaceType"
          WHEN 'DATAROOM' THEN 0
          WHEN 'LIBRARY' THEN 1
          ELSE 2
        END,
        "createdAt"
    ),
    up AS (
      SELECT p."documentId", n.id, n."parentId", n.name, 0 AS depth
      FROM placements p
      JOIN node n ON n.id = p."parentId"
      WHERE n."organizationId" = ${organizationId}
        AND n."nodeType" IN ('FOLDER', 'SECTION')
        AND n."status" = 'active'
      UNION ALL
      SELECT u."documentId", n.id, n."parentId", n.name, u.depth + 1
      FROM up u
      JOIN node n ON n.id = u."parentId"
      WHERE n."organizationId" = ${organizationId}
        AND n."nodeType" IN ('FOLDER', 'SECTION')
        AND n."status" = 'active'
        AND u.depth < ${MAX_FOLDER_DEPTH}
    )
    SELECT
      p."documentId",
      p."dataRoomId",
      u.id AS "ancestorId",
      u.name,
      u.depth
    FROM placements p
    LEFT JOIN up u ON u."documentId" = p."documentId"
  `);
  const partsByDoc = new Map<
    string,
    Array<{
      id: string;
      name: string;
      depth: number;
    }>
  >();
  const roomByDoc = new Map<string, string | null>();
  for (const row of result.rows) {
    if (!roomByDoc.has(row.documentId)) {
      roomByDoc.set(row.documentId, row.dataRoomId);
    }
    if (!row.ancestorId || !row.name || row.depth == null) continue;
    const crumb = { id: row.ancestorId, name: row.name, depth: row.depth };
    const list = partsByDoc.get(row.documentId);
    if (list) list.push(crumb);
    else partsByDoc.set(row.documentId, [crumb]);
  }
  for (const [documentId, dataRoomId] of roomByDoc) {
    paths.set(documentId, {
      folderCrumbs: crumbsRootFirst(partsByDoc.get(documentId)),
      dataRoomId,
    });
  }
  return paths;
}
/** Documents uploaded per visit, attributed exactly by `sourceViewId`. */
export async function fetchVisitUploads(
  organizationId: string,
  viewIds: string[],
): Promise<Map<string, UploadDocRow[]>> {
  const byView = new Map<string, UploadDocRow[]>();
  if (viewIds.length === 0) return byView;
  const rows = await db.query.document.findMany({
    where: {
      organizationId,
      status: "active",
      isArchived: false,
      sourceViewId: { in: viewIds },
    },
    columns: {
      id: true,
      sourceViewId: true,
      createdAt: true,
      name: true,
      type: true,
      contentType: true,
    },
    orderBy: (document, { asc }) => [asc(document.createdAt)],
  });
  const paths = await folderPathsForDocuments(
    organizationId,
    rows.map((row) => row.id),
  );
  for (const row of rows) {
    if (!row.sourceViewId) continue;
    const placed = withUploadPlacement(row, paths);
    const group = byView.get(row.sourceViewId);
    if (group) group.push(placed);
    else byView.set(row.sourceViewId, [placed]);
  }
  return byView;
}
