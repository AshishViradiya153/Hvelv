import "server-only";

import {
  and,
  db,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  not,
  sql,
  type SQL,
} from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import { existsLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import type { FolderDbStatus } from "@/lib/constants";

export type DocAttributeFilterQuery = {
  organizationId?: string | undefined;
  ownerId?: string | undefined;
  uploadedBy?: string | undefined;
  fileTypes?: string[] | undefined;
  viewStatus?: "viewed" | "unviewed" | undefined;
  linkStatus?: "linked" | "unlinked" | undefined;
  agreement?: "agreement" | "file" | undefined;
  library?: "in" | "out" | undefined;
  filterDataRoomId?: string | undefined;
  listStatus?: FolderDbStatus | undefined;
};

export type DocFilterAnchor =
  /** Predicates on the `document` row directly. */
  | "document"
  /** EXISTS(document…) correlated through node.documentId (contentNodes). */
  | "folderPassThrough";

/** True when any doc-attribute filter would widen root scope. */
export function hasDocAttributeFilters(
  params: DocAttributeFilterQuery,
): boolean {
  return Boolean(
    params.ownerId?.trim() ||
    params.uploadedBy?.trim() ||
    params.fileTypes?.length ||
    params.viewStatus ||
    params.linkStatus ||
    params.agreement ||
    params.library ||
    params.filterDataRoomId?.trim(),
  );
}

function docExists(whereConds: SQL[], organizationId?: string): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(document)
      .where(
        and(
          ...whereConds,
          ...(organizationId
            ? [eq(document.organizationId, organizationId)]
            : []),
        ),
      ),
  );
}

export function appendDocAttributeFilters(
  conds: SQL[],
  params: DocAttributeFilterQuery,
  anchor: DocFilterAnchor,
): void {
  const ownerId = params.ownerId?.trim();
  if (ownerId) {
    if (anchor === "document") {
      conds.push(eq(document.ownerId, ownerId));
    } else {
      conds.push(
        docExists(
          [eq(document.id, node.documentId), eq(document.ownerId, ownerId)],
          params.organizationId,
        ),
      );
    }
  }

  const uploadedBy = params.uploadedBy?.trim();
  if (uploadedBy === "viewer" || uploadedBy === "member") {
    const uploadedPred =
      uploadedBy === "viewer"
        ? isNotNull(document.uploadedByViewerId)
        : isNull(document.uploadedByViewerId);
    if (anchor === "document") {
      conds.push(uploadedPred);
    } else {
      conds.push(
        docExists(
          [eq(document.id, node.documentId), uploadedPred],
          params.organizationId,
        ),
      );
    }
  }

  if (params.fileTypes?.length) {
    if (anchor === "document") {
      conds.push(inArray(document.type, params.fileTypes));
    } else {
      conds.push(
        docExists(
          [
            eq(document.id, node.documentId),
            inArray(document.type, params.fileTypes),
          ],
          params.organizationId,
        ),
      );
    }
  }

  const filterDataRoomId = params.filterDataRoomId?.trim();
  if (filterDataRoomId && params.listStatus) {
    if (anchor === "document") {
      conds.push(
        exists(
          db
            .select({ one: sql`1` })
            .from(node)
            .where(
              and(
                eq(node.documentId, document.id),
                eq(node.dataRoomId, filterDataRoomId),
                ...(params.organizationId
                  ? [eq(node.organizationId, params.organizationId)]
                  : []),
                eq(node.spaceType, "DATAROOM"),
                eq(node.nodeType, "DOCUMENT"),
                ...(params.listStatus === "trashed"
                  ? []
                  : [eq(node.status, params.listStatus)]),
              ),
            ),
        ),
      );
    } else {
      // Correlate on outer node.documentId (no document join required).
      const roomExists = sql`EXISTS (
        SELECT 1 FROM node rn
        WHERE rn."documentId" = ${node.documentId}
          AND rn."dataRoomId" = ${filterDataRoomId}
          AND rn."spaceType" = 'DATAROOM'
          AND rn."nodeType" = 'DOCUMENT'
          ${params.listStatus === "trashed" ? sql`` : sql`AND rn."status" = ${params.listStatus}`}
          ${params.organizationId ? sql`AND rn."organizationId" = ${params.organizationId}::uuid` : sql``}
      )`;
      conds.push(roomExists);
    }
  }

  if (params.viewStatus || params.linkStatus) {
    if (anchor === "document") {
      if (params.viewStatus === "viewed") conds.push(gt(document.viewCount, 0));
      else if (params.viewStatus === "unviewed")
        conds.push(eq(document.viewCount, 0));
      if (params.linkStatus === "linked") conds.push(gt(document.linkCount, 0));
      else if (params.linkStatus === "unlinked")
        conds.push(eq(document.linkCount, 0));
    } else {
      const engagementConds: SQL[] = [eq(document.id, node.documentId)];
      if (params.viewStatus === "viewed") {
        engagementConds.push(gt(document.viewCount, 0));
      } else if (params.viewStatus === "unviewed") {
        engagementConds.push(eq(document.viewCount, 0));
      }
      if (params.linkStatus === "linked") {
        engagementConds.push(gt(document.linkCount, 0));
      } else if (params.linkStatus === "unlinked") {
        engagementConds.push(eq(document.linkCount, 0));
      }
      conds.push(docExists(engagementConds, params.organizationId));
    }
  }

  if (params.agreement === "agreement" || params.agreement === "file") {
    const agreementPred = eq(
      document.isAgreement,
      params.agreement === "agreement",
    );
    if (anchor === "document") {
      conds.push(agreementPred);
    } else {
      conds.push(
        docExists(
          [eq(document.id, node.documentId), agreementPred],
          params.organizationId,
        ),
      );
    }
  }

  if (
    (params.library === "in" || params.library === "out") &&
    params.listStatus
  ) {
    if (anchor === "document") {
      const placed = existsLibraryPlacement(
        document.id,
        params.listStatus,
        params.organizationId,
      );
      conds.push(params.library === "in" ? placed : not(placed));
    } else {
      const placed = existsLibraryPlacement(
        sql`${node.documentId}`,
        params.listStatus,
        params.organizationId,
      );
      const libraryPred = params.library === "in" ? placed : not(placed);
      conds.push(libraryPred);
    }
  }
}
