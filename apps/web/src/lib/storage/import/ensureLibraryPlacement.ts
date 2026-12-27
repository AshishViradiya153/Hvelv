import "server-only";

import { eq, type DbOrTx } from "@hvelv/db";

import { assertDocumentUploadCap } from "@/features/billing/server/assertPlanLimit";
import { createNode, moveNode } from "@/features/content/server/nodes/service";
import { andAll } from "@/lib/db/sqlPredicates";

type Placement = { ok: true } | { ok: false; error: string };

/** Ensure an active library placement; a soft-trashed document is reactivated by the caller. */
export async function ensureLibraryPlacement(
  tx: DbOrTx,
  input: {
    organizationId: string;
    documentId: string;
    targetFolderId: string | null;
    actorUserId: string;
  },
): Promise<Placement> {
  const doc = await tx.query.document.findFirst({
    columns: { name: true },
    where: {
      id: input.documentId,
      organizationId: input.organizationId,
    },
  });
  if (!doc) return { ok: false, error: "Document not found" };

  const personalPlacement = await tx.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, input.documentId),
          eq(t.organizationId, input.organizationId),
          eq(t.spaceType, "PERSONAL"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });
  if (personalPlacement) {
    return {
      ok: false,
      error: "Personal documents cannot be moved into All Documents",
    };
  }

  const rows = await tx.query.node.findMany({
    columns: { id: true, parentId: true, status: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, input.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.documentId, input.documentId),
        ),
    },
  });
  const active = rows.find((row) => row.status === "active");
  if (active) {
    if (active.parentId !== input.targetFolderId) {
      await moveNode(tx, {
        nodeId: active.id,
        parentId: input.targetFolderId,
      });
    }
    return { ok: true };
  }

  await assertDocumentUploadCap(tx, input.organizationId, {
    dataRoomId: null,
    libraryVisible: true,
  });
  const scope = {
    spaceType: "LIBRARY" as const,
    organizationId: input.organizationId,
  };
  await createNode(tx, {
    scope,
    nodeType: "DOCUMENT",
    documentId: input.documentId,
    parentId: input.targetFolderId,
    name: doc.name,
    actorId: input.actorUserId,
    nameMode: "auto",
  });
  return { ok: true };
}
