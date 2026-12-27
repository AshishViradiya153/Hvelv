"use server";

import { db, eq, inArray, sql } from "@hvelv/db";

import {
  agreementDeleteError,
  withAgreementAcceptanceFlags,
} from "@/features/agreements/server/agreementGuard";
import {
  withActionAuthAndOrg,
  type ActionContext,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { lockNodeParents } from "@/features/content/server/nodes/ordering";
import {
  assertAllTrashed,
  lockNodesForUpdate,
  lockSubtreeFolders,
  permanentDeleteNodesTx,
} from "@/features/content/server/nodes/service";
import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import { roomDocumentsById } from "@/features/datarooms/server/access/roomDocuments";
import { purgeOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import {
  actionRoomActor,
  dataroomOrgAccessError,
} from "@/features/datarooms/server/rooms/orgAccess";
import {
  auditDocsPurged,
  auditFoldersPurged,
} from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { sqlTextList } from "@/lib/utils/sql";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildDestroyDispatch } from "@/lib/webhooks/objectDispatch";

import { checkBulkLimit, dedupeIds } from "./_bulk";

interface PermDeleteDocsOptions {
  documentIds: string[];
  dataRoomId: string;
  organizationId: string;
}
interface PermDeleteFoldersOptions {
  folderIds: string[];
  dataRoomId: string;
  organizationId: string;
}
const permDeleteRoomDocs = withActionAuthAndOrg<PermDeleteDocsOptions, void>(
  async (
    context: OrgActionContext,
    params: PermDeleteDocsOptions,
  ): Promise<ActionOutcome<void>> => {
    const { documentIds, dataRoomId, organizationId } = params;
    const accessError = await dataroomOrgAccessError(
      dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (accessError) return { success: false, error: accessError };
    const docNodes = await db.query.node.findMany({
      columns: { id: true, documentId: true, parentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "trashed"),
            inArray(t.documentId, documentIds),
          ),
      },
      with: {
        document: {
          columns: {
            id: true,
            name: true,
            isAgreement: true,
            isArchived: true,
          },
        },
      },
    });
    const foundDocIds = new Set(docNodes.map((n) => n.documentId));
    if (foundDocIds.size !== new Set(documentIds).size) {
      return {
        success: false,
        error: "Some documents were not found in this dataroom trash",
      };
    }
    // Agreements are protected in the library; the room path must refuse them
    // the same way.
    const blocked = agreementDeleteError(
      await withAgreementAcceptanceFlags(
        db,
        docNodes
          .map((n) => n.document)
          .filter((doc): doc is NonNullable<typeof doc> => doc !== null),
      ),
    );
    if (blocked) {
      return {
        success: false,
        error: blocked,
      };
    }
    const docDispatches: Array<
      Awaited<ReturnType<typeof buildDestroyDispatch>>
    > = [];
    await db.transaction(async (tx) => {
      // Lock + re-verify inside the tx: a concurrent restore must abort
      // the purge instead of being deleted from the pre-tx snapshot.
      // Canonical order: parent advisories before row locks.
      await lockNodeParents(
        tx,
        { spaceType: "DATAROOM", dataRoomId, organizationId },
        docNodes.map((n) => n.parentId),
      );
      const locked = await lockNodesForUpdate(
        tx,
        docNodes.map((n) => n.id),
      );
      assertAllTrashed(
        locked,
        docNodes.map((n) => n.id),
      );
      docDispatches.push(
        ...(await permanentDeleteNodesTx(tx, {
          organizationId,
          nodeIds: docNodes.map((n) => n.id),
          scope: {
            spaceType: "DATAROOM",
            dataRoomId,
            organizationId,
          },
          userId: context.user.id,
        })),
      );
    });
    enqueueWebhooks(organizationId, docDispatches);
    // Purge runs after the nodes are gone — only then is notExists(node) honest.
    const { purgedIds } = await purgeOrphanRoomDocs({
      organizationId,
      dataRoomId,
      documentIds,
    });
    auditDocsPurged({
      organizationId,
      dataRoomId,
      user: context.user,
      documents: docNodes
        .filter((row) => purgedIds.includes(defined(row.document).id))
        .map((row) => ({
          id: defined(row.document).id,
          name: defined(row.document).name,
        })),
    });
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);
const permDeleteRoomFolders = withActionAuthAndOrg<
  PermDeleteFoldersOptions,
  {
    folderIds: string[];
  }
>(
  async (
    context: OrgActionContext,
    params: PermDeleteFoldersOptions,
  ): Promise<
    ActionOutcome<{
      folderIds: string[];
    }>
  > => {
    const { folderIds, dataRoomId, organizationId } = params;
    const accessError = await dataroomOrgAccessError(
      dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (accessError) return { success: false, error: accessError };
    if (folderIds.length === 0)
      return { success: true, data: { folderIds: [] } };
    const folders = await db.query.node.findMany({
      columns: { id: true, name: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "trashed"),
            inArray(t.id, folderIds),
          ),
      },
    });
    if (folders.length !== folderIds.length) {
      return {
        success: false,
        error: "Some folders were not found in this dataroom trash",
      };
    }
    // One downward walk: every node under the selected folders. Document placements are
    // the DOCUMENT rows in that set - not a per-row ancestor EXISTS (O(room docs × height)).
    const subtree = await db.execute<{
      id: string;
      nodeType: string;
      documentId: string | null;
    }>(sql`WITH RECURSIVE down AS (
        SELECT id, 0 AS depth FROM node
        WHERE id IN (${sqlTextList(folderIds)})
          AND "dataRoomId" = ${dataRoomId}
          AND "spaceType" = 'DATAROOM'
        UNION ALL
        SELECT n.id, d.depth + 1 FROM node n
        JOIN down d ON n."parentId" = d.id
        WHERE n."dataRoomId" = ${dataRoomId}
          AND n."spaceType" = 'DATAROOM'
          AND d.depth < ${MAX_TREE_DEPTH}
      )
      SELECT n.id, n."nodeType", n."documentId"
      FROM down d
      JOIN node n ON n.id = d.id`);
    const allFolderIds = new Set<string>(folderIds);
    const cascadeDocIds: string[] = [];
    for (const row of subtree.rows) {
      allFolderIds.add(row.id);
      if (row.nodeType === "DOCUMENT" && row.documentId) {
        cascadeDocIds.push(row.documentId);
      }
    }
    const subtreeIds = [...allFolderIds];
    const uniqueCascadeDocIds = dedupeIds(cascadeDocIds);
    // Refuse to vaporize freshly uploaded files that raced into the trashed subtree.
    if (uniqueCascadeDocIds.length > 0) {
      const hasActiveChild = await db.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.dataRoomId, dataRoomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.documentId, uniqueCascadeDocIds),
              inArray(t.parentId, subtreeIds),
            ),
        },
      });
      if (hasActiveChild) {
        return {
          success: false,
          error:
            "This folder contains active files. Trash them again and retry.",
        };
      }
    }
    if (uniqueCascadeDocIds.length > 0) {
      const cascadeDocs = await roomDocumentsById({
        organizationId,
        documentIds: uniqueCascadeDocIds,
      });
      const blocked = agreementDeleteError(
        await withAgreementAcceptanceFlags(db, cascadeDocs),
      );
      if (blocked) {
        return {
          success: false,
          error: blocked,
        };
      }
    }
    const { scopedDescendantIds } =
      await import("@/features/content/server/nodes/service/helpers/queries");
    const folderDispatches: Array<
      Awaited<ReturnType<typeof buildDestroyDispatch>>
    > = [];
    let purgedSubtreeIds: string[] = subtreeIds;
    await db.transaction(async (tx) => {
      // Lock roots + recompute the subtree in-tx (pre-tx snapshot races
      // concurrent restores/uploads), then re-verify trashed + no active.
      // Canonical order: parent advisories before subtree row locks.
      const rootParents = await tx.query.node.findMany({
        columns: { parentId: true },
        where: { RAW: (t) => inArray(t.id, folderIds) },
      });
      await lockNodeParents(
        tx,
        { spaceType: "DATAROOM", dataRoomId, organizationId },
        [...rootParents.map((r) => r.parentId), ...subtreeIds],
      );
      for (const rootId of [...folderIds].sort()) {
        await lockSubtreeFolders(tx, rootId);
      }
      const subtreeTx = await scopedDescendantIds(
        tx,
        { space: "DATAROOM", dataRoomId },
        folderIds,
      );
      const lockedTx = await lockNodesForUpdate(tx, subtreeTx);
      assertAllTrashed(lockedTx, subtreeTx);
      purgedSubtreeIds = subtreeTx;
      const activeTx = await tx.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.dataRoomId, dataRoomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.parentId, subtreeTx),
            ),
        },
      });
      if (activeTx) {
        const { ApiError } = await import("@/lib/api/errors");
        throw new ApiError({
          code: "conflict",
          message:
            "This folder contains active files. Trash them again and retry.",
        });
      }
      // In-subtree trashed placements only — never rows outside the destroyed folder.
      const doomedNodes = await tx.query.node.findMany({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.dataRoomId, dataRoomId),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "trashed"),
              inArray(t.documentId, uniqueCascadeDocIds),
              inArray(t.parentId, subtreeTx),
            ),
        },
      });
      folderDispatches.push(
        ...(await permanentDeleteNodesTx(tx, {
          organizationId,
          nodeIds: doomedNodes.map((n) => n.id),
          scope: {
            spaceType: "DATAROOM",
            dataRoomId,
            organizationId,
          },
          userId: context.user.id,
        })),
        ...(await permanentDeleteNodesTx(tx, {
          organizationId,
          nodeIds: purgedSubtreeIds,
          scope: {
            spaceType: "DATAROOM",
            dataRoomId,
            organizationId,
          },
          userId: context.user.id,
        })),
      );
    });
    enqueueWebhooks(organizationId, folderDispatches);
    // Purge runs after the nodes are gone — only then is notExists(node) honest.
    const { purgedIds: folderPurgedIds } = await purgeOrphanRoomDocs({
      organizationId,
      dataRoomId,
      documentIds: uniqueCascadeDocIds,
    });
    auditFoldersPurged({
      organizationId,
      dataRoomId,
      user: context.user,
      folders: folders.map((f) => ({ id: f.id, name: f.name })),
    });
    const cascadeDocRows = (
      await roomDocumentsById({
        organizationId,
        documentIds: uniqueCascadeDocIds,
      })
    ).map((d) => ({ id: d.id, name: d.name }));
    const purgedCascadeDocs = cascadeDocRows.filter((d) =>
      folderPurgedIds.includes(d.id),
    );
    if (purgedCascadeDocs.length > 0) {
      auditDocsPurged({
        organizationId,
        dataRoomId,
        user: context.user,
        documents: purgedCascadeDocs,
      });
    }
    return { success: true, data: { folderIds: purgedSubtreeIds } };
  },
  { minRole: "admin" },
);
export const permDeleteRoomItems = withActionAuthAndOrg<
  {
    documentIds?: string[] | undefined;
    folderIds?: string[] | undefined;
    dataRoomId: string;
    organizationId: string;
  },
  {
    folderIds: string[];
  }
>(
  async (
    _context: ActionContext,
    {
      documentIds = [],
      folderIds = [],
      dataRoomId,
      organizationId,
    }: {
      documentIds?: string[] | undefined;
      folderIds?: string[] | undefined;
      dataRoomId: string;
      organizationId: string;
    },
  ): Promise<
    ActionOutcome<{
      folderIds: string[];
    }>
  > => {
    {
      const limitError = checkBulkLimit(documentIds, folderIds);
      if (limitError) return limitError;
    }
    try {
      const uniqueDocumentIds = dedupeIds(documentIds);
      const uniqueFolderIds = dedupeIds(folderIds);
      let deletedFolderIds: string[] = [];
      if (uniqueDocumentIds.length > 0) {
        const docResult = await permDeleteRoomDocs({
          documentIds: uniqueDocumentIds,
          dataRoomId,
          organizationId,
        });
        if (!docResult.success) {
          return {
            success: false,
            error: docResult.error || "Failed to permanently delete documents",
          };
        }
      }
      if (uniqueFolderIds.length > 0) {
        const folderResult = await permDeleteRoomFolders({
          folderIds: uniqueFolderIds,
          dataRoomId,
          organizationId,
        });
        if (!folderResult.success) {
          return {
            success: false,
            error: folderResult.error || "Failed to permanently delete folders",
          };
        }
        deletedFolderIds = folderResult.data.folderIds;
      }
      return { success: true, data: { folderIds: deletedFolderIds } };
    } catch (error) {
      console.error("Error permanently deleting dataroom items:", error);
      return {
        success: false,
        error: "Failed to permanently delete items",
      };
    }
  },
  { minRole: "admin" },
);
