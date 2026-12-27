import "server-only";

import { eq, type DbOrTx } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import {
  renameNode,
  syncPlacementNames,
} from "@/features/content/server/nodes/service";
import { andAll } from "@/lib/db/sqlPredicates";

export interface SyncDocumentNameInput {
  nodeId: string;
  documentId: string;
  documentName: string;
  organizationId: string;
  finalName?: string | undefined;
}

export async function syncDocName(
  tx: DbOrTx,
  input: SyncDocumentNameInput,
): Promise<string | null> {
  if (input.finalName !== undefined) {
    await renameNode(tx, {
      nodeId: input.nodeId,
      name: input.finalName,
      overridden: false,
    });
    await applyName(tx, input, input.finalName);
    return input.finalName;
  }

  const placed = await tx.query.node.findFirst({
    columns: { name: true },
    where: { RAW: (t) => eq(t.id, input.nodeId) },
  });
  if (!placed || placed.name === input.documentName) {
    return null;
  }
  await applyName(tx, input, placed.name);
  return placed.name;
}

async function applyName(
  tx: DbOrTx,
  input: SyncDocumentNameInput,
  name: string,
): Promise<void> {
  await tx
    .update(document)
    .set({ name, updatedAt: new Date() })
    .where(
      andAll(
        eq(document.id, input.documentId),
        eq(document.organizationId, input.organizationId),
      ),
    );
  await syncPlacementNames(tx, {
    documentId: input.documentId,
    organizationId: input.organizationId,
    name,
  });
}
