"use server";

import { db, eq, inArray, type DbOrTx } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import { agreementTrashError } from "@/features/agreements/server/agreementGuard";
import {
  withActionAuthAndOrg,
  type ActionContext,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { existsLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { trashOrgFoldersByIdsTx } from "@/features/datarooms/server/transfer/moveFromLibrary";
import { AgreementTrashBlockedError } from "@/features/folders/server/folderCrud";
import { ApiError, publicErrorMessage } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildNodeDispatchBatch } from "@/lib/webhooks/objectDispatch";

import { checkBulkLimit, dedupeIds } from "./_bulk";

interface TrashDocsOptions {
  documentIds: string[];
  organizationId: string;
}

interface TrashFoldersOptions {
  folderIds: string[];
  organizationId: string;
}

/** Lock doc rows in-tx and re-run the agreement guard: flagging holds the
 * same lock, so a doc designated mid-flight aborts instead of trashing. */
async function lockAgreementGuardTx(
  tx: DbOrTx,
  organizationId: string,
  documentIds: string[],
): Promise<void> {
  const locked = await tx
    .select({ name: document.name, isAgreement: document.isAgreement })
    .from(document)
    .where(
      andAll(
        eq(document.organizationId, organizationId),
        inArray(document.id, documentIds),
      ),
    )
    .for("update");
  const blocked = agreementTrashError(locked);
  if (blocked) throw new AgreementTrashBlockedError(blocked);
}

type TrashPrecheckError = {
  success: false;
  error: string;
  code: string;
};

/** Pre-tx doc gate shared by solo/mixed trash; null means proceed. */
async function precheckTrashDocs(args: {
  organizationId: string;
  documentIds: string[];
  userId?: string | null | undefined;
  scope?: "ALL" | "SHARED" | undefined;
}): Promise<TrashPrecheckError | null> {
  const { organizationId, documentIds } = args;
  const documents = await db.query.document.findMany({
    columns: { id: true, name: true, ownerId: true, isAgreement: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, documentIds),
          eq(t.organizationId, organizationId),
          existsLibraryPlacement(t.id, "active", organizationId),
        ),
    },
  });
  const notFound: TrashPrecheckError = {
    success: false,
    error:
      "Some documents were not found or you don't have permission to move them",
    code: "not_found",
  };
  if (documents.length !== documentIds.length) return notFound;
  const blocked = agreementTrashError(documents);
  if (blocked) {
    return { success: false, error: blocked, code: "invalid_state" };
  }
  return null;
}

/** Tx-scoped doc trash: agreement lock, placement trash, dispatches, orphans. */
async function trashDocPlacementsTx(
  tx: DbOrTx,
  args: {
    organizationId: string;
    documentIds: string[];
    userId?: string | null | undefined;
    dispatches?: Dispatch[] | undefined;
  },
): Promise<void> {
  const { organizationId, documentIds } = args;
  await lockAgreementGuardTx(tx, organizationId, documentIds);
  // Only LIBRARY nodes trash; the entity soft-trashes when no placements remain.
  const nodes = await tx.query.node.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          inArray(t.documentId, documentIds),
        ),
    },
  });
  const { trashLibraryDocumentNodesTx } =
    await import("@/features/content/server/nodes/service");
  await trashLibraryDocumentNodesTx(tx, {
    organizationId,
    nodeIds: nodes.map((n) => n.id),
    actorId: args.userId,
  });
  args.dispatches?.push(
    ...(await buildNodeDispatchBatch(tx, {
      organizationId,
      nodeIds: nodes.map((n) => n.id),
      action: "trashed",
      userId: args.userId,
    })),
  );
  const { trashOrphanRoomDocs } =
    await import("@/features/datarooms/server/access/roomOnlyDocs");
  await trashOrphanRoomDocs(organizationId, documentIds, tx);
}

/** Tx-scoped folder trash + dispatches. Throws AgreementTrashBlockedError
 * from the folder service guard; callers map it. */
async function trashFoldersTx(
  tx: Parameters<typeof trashOrgFoldersByIdsTx>[0],
  args: {
    organizationId: string;
    folderIds: string[];
    userId?: string | null | undefined;
    dispatches?: Dispatch[] | undefined;
  },
): Promise<Awaited<ReturnType<typeof trashOrgFoldersByIdsTx>>> {
  const result = await trashOrgFoldersByIdsTx(
    tx,
    args.organizationId,
    args.folderIds,
    args.userId ?? undefined,
  );
  if (!result.ok) return result;
  args.dispatches?.push(
    ...(await buildNodeDispatchBatch(tx, {
      organizationId: args.organizationId,
      nodeIds: args.folderIds,
      action: "trashed",
      userId: args.userId,
    })),
  );
  return result;
}

/** Move library placements to trash (node.status); shared by dashboard + API. */
async function executeTrashDocs(
  params: TrashDocsOptions & {
    userId?: string | null | undefined;
    scope?: "ALL" | "SHARED" | undefined;
    dispatches?: Dispatch[] | undefined;
  },
): Promise<ActionOutcome<void>> {
  const { documentIds, organizationId } = params;

  const precheckError = await precheckTrashDocs({
    organizationId,
    documentIds,
    userId: params.userId,
    scope: params.scope,
  });
  if (precheckError) return precheckError;

  await db.transaction((tx) =>
    trashDocPlacementsTx(tx, {
      organizationId,
      documentIds,
      userId: params.userId,
      dispatches: params.dispatches,
    }),
  );

  return { success: true, data: undefined };
}

export const trashDocs = withActionAuthAndOrg<TrashDocsOptions, void>(
  async (
    context: ActionContext,
    params: TrashDocsOptions,
  ): Promise<ActionOutcome<void>> => {
    const documentIds = dedupeIds(params.documentIds);
    const limitError = checkBulkLimit(documentIds, []);
    if (limitError) return limitError;
    const dispatches: Dispatch[] = [];
    const result = await executeTrashDocs({
      ...params,
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
      dispatches,
    });
    if (result.success) {
      enqueueWebhooks(params.organizationId, dispatches);
    }
    return result;
  },
  { minRole: "member" },
);

/** Move folders to trash: parentId → the trash folder. */
async function executeTrashFolders(
  params: TrashFoldersOptions & {
    userId?: string | null | undefined;
    scope?: "ALL" | "SHARED" | undefined;
    dispatches?: Dispatch[] | undefined;
  },
): Promise<ActionOutcome<{ folderIds: string[] }>> {
  const { folderIds, organizationId } = params;
  const uniqueFolderIds = dedupeIds(folderIds);
  if (uniqueFolderIds.length === 0) {
    return { success: true, data: { folderIds: [] } };
  }

  let result: Awaited<ReturnType<typeof trashOrgFoldersByIdsTx>>;
  try {
    result = await db.transaction((tx) =>
      trashFoldersTx(tx, {
        organizationId,
        folderIds: uniqueFolderIds,
        userId: params.userId,
        dispatches: params.dispatches,
      }),
    );
  } catch (error) {
    if (error instanceof AgreementTrashBlockedError) {
      return { success: false, error: error.message, code: "invalid_state" };
    }
    throw error;
  }

  if (!result.ok) {
    return { success: false, error: result.error, code: "not_found" };
  }

  // Full trashed subtree ids (roots + descendants) for tab-closing.
  const { scopedDescendantIds } =
    await import("@/features/content/server/nodes/service/helpers/queries");
  const trashedIds = await scopedDescendantIds(
    db,
    { space: "LIBRARY", organizationId },
    uniqueFolderIds,
  );

  return { success: true, data: { folderIds: trashedIds } };
}

interface TrashLibraryItemsOptions {
  documentIds?: string[] | undefined;
  folderIds?: string[] | undefined;
  organizationId: string;
}

/** Always auth-wrapped; mixed path keeps one tx. */
export const trashItems = withActionAuthAndOrg<
  TrashLibraryItemsOptions,
  { trashedFolderIds: string[] }
>(
  async (
    context,
    params,
  ): Promise<ActionOutcome<{ trashedFolderIds: string[] }>> => {
    const dispatches: Dispatch[] = [];
    const userId = context.user.id;
    const flush = () => enqueueWebhooks(params.organizationId, dispatches);
    const uniqueDocumentIds = dedupeIds(params.documentIds ?? []);
    const uniqueFolderIds = dedupeIds(params.folderIds ?? []);
    const { organizationId } = params;
    {
      const limitError = checkBulkLimit(uniqueDocumentIds, uniqueFolderIds);
      if (limitError) return limitError;
    }
    try {
      const hasDocs = uniqueDocumentIds.length > 0;
      const hasFolders = uniqueFolderIds.length > 0;

      if (hasDocs && !hasFolders) {
        const docResult = await executeTrashDocs({
          documentIds: uniqueDocumentIds,
          organizationId,
          userId,
          scope: contentScopeForRole(context.role),
          dispatches,
        });
        if (!docResult.success) {
          return {
            success: false,
            error: docResult.error || "Failed to move documents to trash",
            code: docResult.code ?? "trash_failed",
          };
        }
        flush();
        return { success: true, data: { trashedFolderIds: [] } };
      }
      if (hasFolders && !hasDocs) {
        const folderResult = await executeTrashFolders({
          folderIds: uniqueFolderIds,
          organizationId,
          userId,
          scope: contentScopeForRole(context.role),
          dispatches,
        });
        if (!folderResult.success) {
          return {
            success: false,
            error: folderResult.error || "Failed to move folders to trash",
            code: folderResult.code ?? "trash_failed",
          };
        }
        flush();
        return {
          success: true,
          data: {
            trashedFolderIds: folderResult.data.folderIds,
          },
        };
      }
      if (!hasDocs && !hasFolders) {
        return { success: true, data: { trashedFolderIds: [] } };
      }

      // Mixed selection: precheck docs, then one tx for docs + folders.
      const precheckError = await precheckTrashDocs({
        organizationId,
        documentIds: uniqueDocumentIds,
        userId,
        scope: contentScopeForRole(context.role),
      });
      if (precheckError) return precheckError;

      await db.transaction(async (tx) => {
        await trashDocPlacementsTx(tx, {
          organizationId,
          documentIds: uniqueDocumentIds,
          userId,
          dispatches,
        });
        const folderResult = await trashFoldersTx(tx, {
          organizationId,
          folderIds: uniqueFolderIds,
          userId,
          dispatches,
        });
        if (!folderResult.ok) {
          throw new ApiError({
            code: "not_found",
            message: folderResult.error,
          });
        }
      });

      const { scopedDescendantIds } =
        await import("@/features/content/server/nodes/service/helpers/queries");
      const trashedFolderIds = await scopedDescendantIds(
        db,
        { space: "LIBRARY", organizationId },
        uniqueFolderIds,
      );
      flush();

      return { success: true, data: { trashedFolderIds } };
    } catch (error) {
      if (error instanceof AgreementTrashBlockedError) {
        return {
          success: false,
          error: error.message,
          code: "invalid_state",
        };
      }
      return {
        success: false,
        error: publicErrorMessage(
          error,
          "Failed to move items to trash",
          "trash:items",
        ),
        code: error instanceof ApiError ? error.code : "internal_error",
      };
    }
  },
  { minRole: "member" },
);
