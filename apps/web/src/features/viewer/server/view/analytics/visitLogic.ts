import "server-only";

import { sql, type SQL } from "@hvelv/db";

export type ViewerContentType = "document" | "dataroom" | "collect";

function isRoomDocumentOpen(input: {
  viewType: string;
  documentId?: string | null | undefined;
}): boolean {
  return input.viewType === "DATAROOM_VIEW" && Boolean(input.documentId);
}

/** Counts link visits, not in-room file opens. */
export function isLinkSession(input: {
  viewType: string;
  documentId?: string | null | undefined;
}): boolean {
  return !isRoomDocumentOpen(input);
}

/** Room landing or room-dest collect; not an in-room file open. */
export function isRoomSession(input: {
  viewType: string;
  documentId?: string | null | undefined;
}): boolean {
  if (input.viewType === "FILE_REQUEST_VIEW") return !input.documentId;
  return input.viewType === "DATAROOM_VIEW" && !input.documentId;
}

/** Counts a visit: a link session, or a deep-linked room document that is
 *  itself the visit because no room landing view exists yet. */
export function isVisitView(input: {
  viewType: string;
  documentId?: string | null | undefined;
  isRoomSessionView?: boolean | undefined;
}): boolean {
  return input.isRoomSessionView === true || isLinkSession(input);
}

export function contentKey(type: ViewerContentType, id: string): string {
  switch (type) {
    case "collect":
      return `collect_${id}`;
    case "document":
      return `doc_${id}`;
    case "dataroom":
      return `dr_${id}`;
  }
}

export type VisitKeySql = {
  type: SQL;
  id: SQL;
  present: SQL;
};

/** Classifies a view's content for SQL grouping. */
export function visitKeySql(alias: SQL): VisitKeySql {
  const isFileRequest = sql`${alias}."viewType" = 'FILE_REQUEST_VIEW'`;
  const notFileRequest = sql`${alias}."viewType" <> 'FILE_REQUEST_VIEW'`;
  const linkId = sql`${alias}."linkId"`;
  const documentId = sql`${alias}."documentId"`;
  const dataRoomId = sql`${alias}."dataRoomId"`;
  return {
    type: sql`CASE
      WHEN ${isFileRequest} THEN 'collect'
      WHEN ${documentId} IS NOT NULL THEN 'document'
      ELSE 'dataroom'
    END`,
    id: sql`CASE
      WHEN ${isFileRequest} THEN ${linkId}
      WHEN ${documentId} IS NOT NULL THEN ${documentId}
      ELSE ${dataRoomId}
    END`,
    present: sql`(${isFileRequest} AND ${linkId} IS NOT NULL)
      OR (${notFileRequest} AND (${documentId} IS NOT NULL OR ${dataRoomId} IS NOT NULL))`,
  };
}
