import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";

import "server-only";

import { eq, isNull, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { assertDocumentUploadCap } from "@/features/billing/server";
import {
  appendKey,
  assignInsertedRanks,
  isRankedNodeType,
  keyAfterForCreate,
  keyBefore,
  keyIntoSection,
  keyUnsectioned,
  lockNodeParent,
  maybeCompact,
  NodePlacementError,
} from "@/features/content/server/nodes/ordering";
import { assertFolderParent } from "@/features/content/server/nodes/service/helpers/folderParent";
import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { andAll } from "@/lib/db/sqlPredicates";

import { NodeNameConflictError } from "./helpers/naming/nodeNameConflictError";
import { withNameCollisionRetry } from "./helpers/naming/withNameCollisionRetry";
import {
  assertDepthWithinLimit,
  FOLDER_NAME_MESSAGE,
  isValidFolderName,
  requireActiveFolderParent,
  scopeWhere,
  type NodeInput,
} from "./shared";

export async function createNode(
  tx: DbOrTx,
  input: NodeInput,
): Promise<string> {
  const {
    scope,
    nodeType,
    documentId,
    parentId,
    beforeNodeId,
    afterNodeId,
    intoSectionId,
    actorId,
  } = input;
  const status = input.status ?? "active";
  const trimmed = input.name.trim();
  if (!trimmed)
    throw new ApiError({
      code: "bad_request",
      message: "Name cannot be empty",
    });
  if (nodeType === "FOLDER" && !isValidFolderName(trimmed)) {
    throw new ApiError({ code: "bad_request", message: FOLDER_NAME_MESSAGE });
  }
  const placeCount = [beforeNodeId, afterNodeId, intoSectionId].filter(
    Boolean,
  ).length;
  if (placeCount > 1) {
    throw new NodePlacementError(
      "Provide beforeNodeId, afterNodeId, or intoSectionId, not more than one",
    );
  }
  if (nodeType === "SECTION" && intoSectionId) {
    throw new NodePlacementError(
      "intoSectionId cannot be used when creating a section",
    );
  }
  if (nodeType === "DOCUMENT" && !documentId) {
    throw new Error("Document nodes require a documentId");
  }
  if ((nodeType === "FOLDER" || nodeType === "SECTION") && documentId) {
    throw new Error(
      nodeType === "SECTION"
        ? "Section nodes must not reference a document"
        : "Folder nodes must not reference a document",
    );
  }
  // Lock before validate to close TOCTOU.
  await lockNodeParent(tx, scope, parentId ?? null);
  if (parentId) await assertFolderParent(tx, scope, parentId, status);
  const position = intoSectionId
    ? await keyIntoSection(tx, scope, parentId ?? null, intoSectionId)
    : beforeNodeId
      ? await keyBefore(tx, scope, parentId ?? null, beforeNodeId)
      : afterNodeId
        ? await keyAfterForCreate(
            tx,
            scope,
            parentId ?? null,
            afterNodeId,
            nodeType,
          )
        : nodeType === "SECTION" || status === "trashed"
          ? await appendKey(tx, scope, parentId ?? null)
          : await keyUnsectioned(tx, scope, parentId ?? null);
  // Re-verify under a row lock (validation above was advisory only).
  if (parentId && status === "active") {
    await requireActiveFolderParent(tx, scope, parentId);
  }
  await assertDepthWithinLimit(tx, parentId ?? null);
  const insertNode = (name: string) =>
    tx
      .insert(node)
      .values({
        organizationId: scope.organizationId,
        spaceType: scope.spaceType,
        dataRoomId: scope.spaceType === "DATAROOM" ? scope.dataRoomId : null,
        nodeType,
        documentId: documentId ?? null,
        parentId: parentId ?? null,
        name,
        nameKey: nameKeyOf(name),
        nameOverridden: false,
        position,
        indexNumber: null,
        status,
        deletedAt: status === "trashed" ? new Date() : null,
        ownerId:
          scope.spaceType === "PERSONAL" ? scope.ownerId : (actorId ?? null),
        createdBy: actorId ?? null,
        updatedBy: actorId ?? null,
      })
      .returning({ id: node.id });

  let id: Array<{ id: string }>;
  if (input.nameMode === "auto") {
    id = await withNameCollisionRetry({
      tx,
      savepoint: "create_node_attempt",
      desired: trimmed,
      run: insertNode,
    });
  } else {
    // Claim name under the parent lock (same status namespace).
    const claimant = nameKeyOf(trimmed);
    const taken = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            scopeWhere(scope)(t),
            eq(t.spaceType, scope.spaceType),
            eq(t.status, status),
            (parentId ?? null) === null
              ? isNull(t.parentId)
              : eq(t.parentId, parentId as string),
            eq(t.nameKey, claimant),
          ),
      },
    });
    if (taken) throw new NodeNameConflictError(trimmed);
    id = await insertNode(trimmed);
  }
  if (status === "active") {
    const compacted = await maybeCompact(tx, scope, parentId ?? null, [
      position,
    ]);
    if (
      !compacted &&
      isRankedNodeType(nodeType) &&
      scope.spaceType === "DATAROOM"
    ) {
      await assignInsertedRanks(tx, scope, parentId ?? null, [
        { id: defined(id[0]).id, position },
      ]);
    }
  }
  return defined(id[0]).id;
}

/** Claim the metered LIBRARY pool inside the placement's own transaction. */
export async function createLibraryPlacement(
  tx: DbOrTx,
  input: {
    organizationId: string;
    documentId: string;
    name: string;
    actorId: string;
  },
): Promise<string> {
  await assertDocumentUploadCap(tx, input.organizationId, {
    dataRoomId: null,
    libraryVisible: true,
  });
  return createNode(tx, {
    scope: { spaceType: "LIBRARY", organizationId: input.organizationId },
    nodeType: "DOCUMENT",
    documentId: input.documentId,
    parentId: null,
    name: input.name,
    actorId: input.actorId,
    nameMode: "auto",
  });
}
