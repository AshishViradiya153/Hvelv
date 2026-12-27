import {
  agreementDeleteError,
  agreementRetentionError,
  documentIdsWithViewAcceptances,
  withAgreementAcceptanceFlags,
} from "@/features/agreements/server/agreementGuard";
import { isAdmin } from "@/features/auth/shared/roles";
import {
  lockNodeParent,
  lockNodeParents,
} from "@/features/content/server/nodes/ordering";
import {
  lockNodesForUpdate,
  lockSubtreeFolders,
  permanentDeleteNode,
  permanentDeleteNodesTx,
} from "@/features/content/server/nodes/service";
import { scopeOfRow } from "@/features/content/server/nodes/service/helpers/batchLookups";
import { existsLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { scopedDescendantIds } from "@/features/content/server/nodes/service/helpers/queries";
import { destroyPersonalNodeCore } from "@/features/content/server/nodes/service/personalLifecycle";
import { bumpDocumentLinkCounts } from "@/features/documents/server/service/documentCounters";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildDestroyDispatch } from "@/lib/webhooks/objectDispatch";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq, inArray, ne } from "@hvelv/db";
import { document } from "@hvelv/db/schema";
import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  resolveTrashedDoc,
  type DocumentAccessContext,
} from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";
import { deleteDocFiles } from "@/lib/storage/deleteDocFiles";

import { isPersonalSpace } from "./nodesMutationCreate";
import {
  loadOrgNode,
  notExistsAnyPlacement,
  paramId,
  type NodeRouteParams,
} from "./nodesMutationShared";
import { assertNodeVisible } from "./nodesMutationUpdate";

/** Requires library:permanent_delete (OWNER/ADMIN seeds) outside personal
 * space; personal deletes bypass it for the owner's own nodes. */
async function destroyNodeResourceCore(
  _request: NextRequest,
  context: DocumentAccessContext,
  params: NodeRouteParams,
) {
  const nodeId = paramId(params);
  if (!isPersonalSpace(_request) && !isAdmin(context.role)) {
    throw new ApiError({ code: "forbidden", message: "Not found" });
  }
  if (isPersonalSpace(_request)) {
    let deletedDocs: Awaited<ReturnType<typeof destroyPersonalNodeCore>> = [];
    await db.transaction(async (tx) => {
      deletedDocs = await destroyPersonalNodeCore(tx, {
        organizationId: context.organizationId,
        ownerId: context.userId,
        nodeId,
      });
    });
    if (deletedDocs.length > 0) {
      const storageError = await deleteDocFiles(
        context.organizationId,
        deletedDocs.map((doc) => ({
          ...doc,
          versions: doc.DocumentVersions,
        })),
      );
      if (storageError.error) {
        console.error(storageError.error, {
          organizationId: context.organizationId,
          documentIds: deletedDocs.map((doc) => doc.id),
        });
      }
    }
    return { id: nodeId, destroyed: true as const };
  }
  const row = await loadOrgNode(nodeId, context.organizationId);
  if (!row || row.spaceType !== "LIBRARY") {
    throw new ApiError({
      code: "not_found",
      message: "Node not found",
    });
  }
  // Destroy targets trashed docs: use the trashed-aware ACL (the active
  // gate false-negatives for SHARED holders of library:permanent_delete).
  if (row.nodeType === "DOCUMENT" && row.documentId) {
    await resolveTrashedDoc(context, row.documentId);
  } else {
    await assertNodeVisible(context, row);
  }

  // SECTION falls through to the folder purge flow below: agreement check,
  // active-subtree conflict, and orphan-document purge (never a bare delete).
  if (row.nodeType === "DOCUMENT" && row.status !== "trashed") {
    throw new ApiError({
      code: "not_found",
      message: "Trashed node not found",
    });
  }

  if (row.nodeType === "DOCUMENT" && row.documentId) {
    // Captured: property narrowing does not survive into the RAW closure.
    const documentId = row.documentId;
    const doc = await db.query.document.findFirst({
      columns: {
        id: true,
        name: true,
        isAgreement: true,
        isArchived: true,
        storageType: true,
        originalFilePath: true,
        externalUri: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, documentId),
            eq(t.organizationId, context.organizationId),
            existsLibraryPlacement(t.id, "trashed", context.organizationId),
          ),
      },
      with: {
        DocumentVersions: {
          columns: {
            storageType: true,
            originalFilePath: true,
            externalUri: true,
            transcodedFilePath: true,
            convertedPdfPath: true,
            bucket: true,
            region: true,
            provider: true,
            endpoint: true,
            credentialId: true,
            keyPrefix: true,
            forcePathStyle: true,
          },
          with: { pages: { columns: { originalPath: true } } },
        },
      },
    });
    if (!doc) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }
    const blocked = agreementDeleteError(
      await withAgreementAcceptanceFlags(db, [doc]),
    );
    if (blocked) {
      throw new ApiError({ code: "bad_request", message: blocked });
    }
    const retainedDocIds = await documentIdsWithViewAcceptances(db, [doc.id]);
    if (retainedDocIds.has(doc.id)) {
      throw new ApiError({
        code: "bad_request",
        message: agreementRetentionError([doc.name]),
      });
    }

    let dispatch: Awaited<ReturnType<typeof buildDestroyDispatch>> = null;
    const purgedDoc = await db.transaction(async (tx) => {
      // Lock + re-verify trashed in-tx (concurrent restore must abort),
      // and recompute "other placement" here, not from the pre-tx snapshot.
      // (Parent advisory first: canonical lock order, no inversion.)
      await lockNodeParent(
        tx,
        scopeOfRow({ ...row, organizationId: context.organizationId }),
        row.parentId ?? null,
      );
      const locked = await lockNodesForUpdate(tx, [nodeId]);
      if (locked.get(nodeId) !== "trashed") {
        throw new ApiError({
          code: "conflict",
          message: "This item changed. Refresh and try again.",
        });
      }
      const otherPlacement = await tx.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.documentId, doc.id),
              eq(t.organizationId, context.organizationId),
              eq(t.nodeType, "DOCUMENT"),
              ne(t.id, nodeId),
            ),
        },
      });
      dispatch = await buildDestroyDispatch(tx, {
        organizationId: context.organizationId,
        nodeId,
        userId: context.userId,
      });
      await permanentDeleteNode(tx, { nodeId });
      if (!otherPlacement) {
        // Recheck in-tx: an acceptance landing after the pre-tx check must
        // refuse here, not cascade-delete silently.
        const retainedTx = await documentIdsWithViewAcceptances(tx, [doc.id]);
        if (retainedTx.has(doc.id)) {
          throw new ApiError({
            code: "conflict",
            message: agreementRetentionError([doc.name]),
          });
        }
        const cascadeLinks = await tx.query.Link.findMany({
          columns: { agreementDocumentId: true, isArchived: true },
          where: { documentId: doc.id },
        });
        const deletedRows = await tx
          .delete(document)
          .where(
            andAll(
              eq(document.id, doc.id),
              eq(document.organizationId, context.organizationId),
              notExistsAnyPlacement(context.organizationId),
            ),
          )
          .returning({ id: document.id });
        if (deletedRows.length > 0) {
          // The doc's links cascade-deleted: settle agreement counters.
          const agreementDeltas = new Map<string, number>();
          for (const link of cascadeLinks) {
            if (
              link.isArchived ||
              !link.agreementDocumentId ||
              link.agreementDocumentId === doc.id
            ) {
              continue;
            }
            agreementDeltas.set(
              link.agreementDocumentId,
              (agreementDeltas.get(link.agreementDocumentId) ?? 0) - 1,
            );
          }
          await bumpDocumentLinkCounts(
            tx,
            agreementDeltas,
            context.organizationId,
          );
        }
        return deletedRows.length > 0;
      }
      return false;
    });
    enqueueWebhooks(context.organizationId, dispatch);

    // Post-commit blob purge so a failed tx can't leave rows without objects.
    if (purgedDoc) {
      const storageError = await deleteDocFiles(context.organizationId, [
        { ...doc, versions: doc.DocumentVersions },
      ]);
      if (storageError.error) {
        console.error(storageError.error, {
          organizationId: context.organizationId,
          documentId: doc.id,
        });
      }
    }
    return { id: nodeId, destroyed: true as const };
  }

  if (row.nodeType === "FOLDER" && row.status !== "trashed") {
    throw new ApiError({
      code: "not_found",
      message: "Trashed node not found",
    });
  }

  if (row.nodeType !== "FOLDER" && row.nodeType !== "SECTION") {
    throw new ApiError({
      code: "bad_request",
      message: "Unsupported node type",
    });
  }

  const allFolderIds = await scopedDescendantIds(
    db,
    { space: "LIBRARY", organizationId: context.organizationId },
    [nodeId],
  );
  if (allFolderIds.length > 0) {
    const activeInSubtree = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, context.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            inArray(t.parentId, allFolderIds),
          ),
      },
    });
    if (activeInSubtree) {
      throw new ApiError({
        code: "conflict",
        message:
          row.nodeType === "SECTION"
            ? "This section contains active files. Trash them again and retry."
            : "This folder contains active files. Trash them again and retry.",
      });
    }
  }
  const trashedDocNodes = await db.query.node.findMany({
    columns: { id: true, documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, context.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "trashed"),
          inArray(t.parentId, allFolderIds),
        ),
    },
  });
  const trashedDocIds = [
    ...new Set(
      trashedDocNodes
        .map((n) => n.documentId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const documentsInFolders =
    trashedDocIds.length > 0
      ? await db.query.document.findMany({
          columns: {
            id: true,
            name: true,
            ownerId: true,
            storageType: true,
            originalFilePath: true,
            externalUri: true,
            isAgreement: true,
            isArchived: true,
          },
          where: {
            RAW: (t) =>
              andAll(
                inArray(t.id, trashedDocIds),
                eq(t.organizationId, context.organizationId),
                existsLibraryPlacement(t.id, "trashed", context.organizationId),
              ),
          },
          with: {
            DocumentVersions: {
              columns: {
                storageType: true,
                originalFilePath: true,
                externalUri: true,
                transcodedFilePath: true,
                convertedPdfPath: true,
                bucket: true,
                region: true,
                provider: true,
                endpoint: true,
                credentialId: true,
                keyPrefix: true,
                forcePathStyle: true,
              },
              with: { pages: { columns: { originalPath: true } } },
            },
          },
        })
      : [];

  // Subtree documents gate: root-folder ownership doesn't cover
  // collaborators' docs placed in the folders (trashed: any-status).

  // Agreements may never be hard-deleted through a folder destroy.
  const blocked = agreementDeleteError(
    await withAgreementAcceptanceFlags(db, documentsInFolders),
  );
  if (blocked) {
    throw new ApiError({ code: "bad_request", message: blocked });
  }
  const folderRetainedIds = await documentIdsWithViewAcceptances(
    db,
    documentsInFolders.map((d) => d.id),
  );
  if (folderRetainedIds.size > 0) {
    throw new ApiError({
      code: "bad_request",
      message: agreementRetentionError(
        documentsInFolders
          .filter((d) => folderRetainedIds.has(d.id))
          .map((d) => d.name),
      ),
    });
  }

  // Doomed/survivor sets are recomputed inside the tx below (snapshot
  // races concurrent restores); only in-subtree trashed placements die.
  let purgedDocIds: string[] = [];
  const folderDispatches: Array<
    Awaited<ReturnType<typeof buildDestroyDispatch>>
  > = [];
  await db.transaction(async (tx) => {
    // Lock subtree + parent advisories first (canonical order), recompute
    // in-tx, re-run active check: racing restores must not die pre-tx.
    await lockNodeParents(
      tx,
      { spaceType: "LIBRARY", organizationId: context.organizationId },
      [row.parentId ?? null, ...allFolderIds],
    );
    await lockSubtreeFolders(tx, nodeId);
    const subtreeTx = await scopedDescendantIds(
      tx,
      { space: "LIBRARY", organizationId: context.organizationId },
      [nodeId],
    );
    const rootLocked = await lockNodesForUpdate(tx, [nodeId]);
    if (rootLocked.get(nodeId) !== row.status) {
      throw new ApiError({
        code: "conflict",
        message: "This item changed. Refresh and try again.",
      });
    }
    const activeInSubtreeTx = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, context.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            inArray(t.parentId, subtreeTx),
          ),
      },
    });
    if (activeInSubtreeTx) {
      throw new ApiError({
        code: "conflict",
        message:
          row.nodeType === "SECTION"
            ? "This section contains active files. Trash them again and retry."
            : "This folder contains active files. Trash them again and retry.",
      });
    }
    const trashedDocNodesTx = await tx.query.node.findMany({
      columns: { id: true, documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, context.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "trashed"),
            inArray(t.parentId, subtreeTx),
          ),
      },
    });
    const docLocked = await lockNodesForUpdate(
      tx,
      trashedDocNodesTx.map((trashedNode) => trashedNode.id),
    );
    for (const trashedNode of trashedDocNodesTx) {
      if (docLocked.get(trashedNode.id) !== "trashed") {
        throw new ApiError({
          code: "conflict",
          message: "This item changed. Refresh and try again.",
        });
      }
    }
    // into the subtree after the pre-check must not be permanently deleted.
    const doomedTx = new Set(
      trashedDocNodesTx.map((trashedNode) => trashedNode.id),
    );
    const sharedTx = new Set<string>();
    if (documentsInFolders.length > 0) {
      const survivorsTx = await tx.query.node.findMany({
        columns: { id: true, documentId: true },
        where: {
          RAW: (t) =>
            andAll(
              inArray(
                t.documentId,
                documentsInFolders.map((d) => d.id),
              ),
              eq(t.organizationId, context.organizationId),
              eq(t.nodeType, "DOCUMENT"),
            ),
        },
      });
      for (const survivor of survivorsTx) {
        if (survivor.documentId && !doomedTx.has(survivor.id))
          sharedTx.add(survivor.documentId);
      }
    }
    const hardDeleteIdsTx = documentsInFolders
      .filter((d) => !sharedTx.has(d.id))
      .map((d) => d.id);
    if (documentsInFolders.length > 0) {
      // One batched delete (snapshot + doc deletes + recursive folder delete)
      // instead of ~3 round trips per doomed node.
      folderDispatches.push(
        ...(await permanentDeleteNodesTx(tx, {
          organizationId: context.organizationId,
          nodeIds: [...doomedTx],
          scope: {
            spaceType: "LIBRARY",
            organizationId: context.organizationId,
          },
          userId: context.userId,
        })),
      );
      if (hardDeleteIdsTx.length > 0) {
        const retainedTx = await documentIdsWithViewAcceptances(
          tx,
          hardDeleteIdsTx,
        );
        if (retainedTx.size > 0) {
          throw new ApiError({
            code: "conflict",
            message: agreementRetentionError(
              documentsInFolders
                .filter((d) => retainedTx.has(d.id))
                .map((d) => d.name),
            ),
          });
        }
        const deletedRows = await tx
          .delete(document)
          .where(
            andAll(
              inArray(document.id, hardDeleteIdsTx),
              eq(document.organizationId, context.organizationId),
              notExistsAnyPlacement(context.organizationId),
            ),
          )
          .returning({ id: document.id });
        purgedDocIds = deletedRows.map((row) => row.id);
      }
    }
    folderDispatches.push(
      ...(await permanentDeleteNodesTx(tx, {
        organizationId: context.organizationId,
        nodeIds: subtreeTx,
        scope: {
          spaceType: "LIBRARY",
          organizationId: context.organizationId,
        },
        userId: context.userId,
      })),
    );
  });

  // Post-commit blob purge: see the document path for the rationale.
  if (purgedDocIds.length > 0) {
    const purgedSet = new Set(purgedDocIds);
    const storageError = await deleteDocFiles(
      context.organizationId,
      documentsInFolders
        .filter((doc) => purgedSet.has(doc.id))
        .map((doc) => ({
          ...doc,
          versions: doc.DocumentVersions,
        })),
    );
    if (storageError.error) {
      console.error(storageError.error, {
        organizationId: context.organizationId,
        nodeId,
      });
    }
  }

  return { id: nodeId, destroyed: true as const };
}

export async function destroyNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await destroyNodeResourceCore(
      request,
      {
        organizationId: context.organizationId,
        userId: asUserId(actor.userId),
        role: actor.role,
      },
      { ...params, nodeId: routeParam(params, "id") },
    ),
  });
}
