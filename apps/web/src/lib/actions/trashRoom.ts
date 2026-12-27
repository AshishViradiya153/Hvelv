"use server";

import { db, eq, inArray, type DbOrTx } from "@hvelv/db";

import { agreementTrashError } from "@/features/agreements/server/agreementGuard";
import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { rebalanceRanks } from "@/features/content/server/nodes/ordering";
import { trashNode } from "@/features/content/server/nodes/service";
import { scopedDescendantIds } from "@/features/content/server/nodes/service/helpers/queries";
import { lockWritableRoomTx } from "@/features/datarooms/server";
import { trashOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import {
  actionRoomActor,
  dataroomAccessErrors,
} from "@/features/datarooms/server/rooms/orgAccess";
import { ApiError, publicErrorMessage } from "@/lib/api/errors";
import {
  auditDocsTrashed,
  auditFoldersTrashed,
} from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { buildNodeDispatchBatch } from "@/lib/webhooks/objectDispatch";

import { checkBulkLimit, dedupeIds } from "./_bulk";

interface TrashItemsOptions {
  dataRoomId: string;
  organizationId: string;
  documentIds: string[];
  folderIds: string[];
}

function docNodeIds(rows: Array<{ documentId: string | null }>): string[] {
  return rows
    .map((r) => r.documentId)
    .filter((id): id is string => Boolean(id));
}

async function activeDocNodes(
  tx: DbOrTx,
  dataRoomId: string,
  documentIds: string[],
): Promise<
  Array<{
    id: string;
    parentId: string | null;
    documentId: string | null;
    document: { id: string; name: string; isAgreement: boolean } | null;
  }>
> {
  if (documentIds.length === 0) return [];
  const rows = await tx.query.node.findMany({
    columns: { id: true, parentId: true, documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          inArray(t.documentId, documentIds),
        ),
    },
    with: {
      document: { columns: { id: true, name: true, isAgreement: true } },
    },
  });
  const found = new Set(rows.map((r) => r.documentId));
  if (found.size !== new Set(documentIds).size) {
    throw new Error("Some documents were not found in this dataroom");
  }
  return rows;
}

async function activeFolders(
  tx: DbOrTx,
  dataRoomId: string,
  folderIds: string[],
): Promise<Array<{ id: string; name: string; parentId: string | null }>> {
  if (folderIds.length === 0) return [];
  const folders = await tx.query.node.findMany({
    columns: { id: true, name: true, parentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
          inArray(t.id, folderIds),
        ),
    },
  });
  if (folders.length !== folderIds.length) {
    throw new Error("Some folders were not found in this dataroom");
  }
  return folders;
}

async function descendantDocNodes(
  tx: DbOrTx,
  dataRoomId: string,
  descendantIds: string[],
): Promise<
  Array<{
    documentId: string | null;
    document: { id: string; name: string; isAgreement: boolean } | null;
  }>
> {
  if (descendantIds.length === 0) return [];
  return tx.query.node.findMany({
    columns: { documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.nodeType, "DOCUMENT"),
          inArray(t.id, descendantIds),
        ),
    },
    with: {
      document: { columns: { id: true, name: true, isAgreement: true } },
    },
  });
}

const trashRoomItems = withActionAuthAndOrg<
  TrashItemsOptions,
  { folderIds: string[] }
>(
  async (
    context: OrgActionContext,
    params: TrashItemsOptions,
  ): Promise<ActionOutcome<{ folderIds: string[] }>> => {
    const { dataRoomId, organizationId } = params;
    const documentIds = dedupeIds(params.documentIds);
    const folderIds = dedupeIds(params.folderIds);
    const { writable } = await dataroomAccessErrors(
      dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (writable) return { success: false, error: writable };
    try {
      const result = await db.transaction(async (tx) => {
        await lockWritableRoomTx(tx, dataRoomId, organizationId);
        const docs = await activeDocNodes(tx, dataRoomId, documentIds);
        const folders = await activeFolders(tx, dataRoomId, folderIds);

        const descendantIds =
          folders.length > 0
            ? await scopedDescendantIds(
                tx,
                { space: "DATAROOM", dataRoomId },
                folders.map((f) => f.id),
              )
            : [];
        const descendantDocs = await descendantDocNodes(
          tx,
          dataRoomId,
          descendantIds,
        );

        const affectedDocIds = new Set<string>([
          ...docNodeIds(docs),
          ...docNodeIds(descendantDocs),
        ]);

        // Agreements are protected in the library; the room path must refuse them the same
        // way or the same document can be destroyed from either screen.
        const blocked = agreementTrashError(
          [...docs, ...descendantDocs]
            .map((d) => d.document)
            .filter((doc): doc is NonNullable<typeof doc> => doc !== null),
        );
        if (blocked) {
          throw new ApiError({ code: "conflict", message: blocked });
        }

        for (const d of docs) {
          await trashNode(tx, {
            nodeId: d.id,
            actorId: context.user.id,
            deferRanks: true,
          });
        }
        for (const f of folders) {
          await trashNode(tx, {
            nodeId: f.id,
            actorId: context.user.id,
            deferRanks: true,
          });
        }
        // One renumber per affected parent instead of a range shift per item.
        await rebalanceRanks(
          tx,
          { spaceType: "DATAROOM", dataRoomId, organizationId },
          [...docs.map((d) => d.parentId), ...folders.map((f) => f.parentId)],
        );
        await trashOrphanRoomDocs(organizationId, [...affectedDocIds], tx);

        const dispatches = await buildNodeDispatchBatch(tx, {
          organizationId,
          nodeIds: [...docs, ...folders].map((node) => node.id),
          action: "trashed",
          userId: context.user.id,
        });

        const auditDocs = new Map<string, string>();
        for (const d of docs) {
          auditDocs.set(defined(d.document).id, defined(d.document).name);
        }
        for (const d of descendantDocs) {
          if (d.document) auditDocs.set(d.document.id, d.document.name);
        }

        return {
          folderIds: descendantIds,
          dispatches,
          auditFolders: folders.map((f) => ({ id: f.id, name: f.name })),
          auditDocs: [...auditDocs].map(([id, name]) => ({ id, name })),
        };
      });

      if (result.auditFolders.length > 0) {
        auditFoldersTrashed({
          organizationId,
          dataRoomId,
          user: context.user,
          folders: result.auditFolders,
        });
      }
      if (result.auditDocs.length > 0) {
        auditDocsTrashed({
          organizationId,
          dataRoomId,
          user: context.user,
          documents: result.auditDocs,
        });
      }
      return { success: true, data: { folderIds: result.folderIds } };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(
          error,
          "Failed to move items to trash",
          "room:trash-folder",
        ),
      };
    }
  },
  { minRole: "admin" },
);

export async function trashDrItems({
  dataRoomId,
  organizationId,
  documentIds = [],
  folderIds = [],
}: {
  dataRoomId: string;
  organizationId: string;
  documentIds?: string[] | undefined;
  folderIds?: string[] | undefined;
}): Promise<{
  success: boolean;
  error?: string | undefined;
  trashedFolderIds?: string[] | undefined;
}> {
  const limitError = checkBulkLimit(documentIds, folderIds);
  if (limitError) return limitError;

  const result = await trashRoomItems({
    dataRoomId,
    organizationId,
    documentIds: dedupeIds(documentIds),
    folderIds: dedupeIds(folderIds),
  });
  if (!result.success) {
    return {
      success: false,
      error: result.error || "Failed to move items to trash",
    };
  }
  return {
    success: true,
    trashedFolderIds: result.data.folderIds,
  };
}
