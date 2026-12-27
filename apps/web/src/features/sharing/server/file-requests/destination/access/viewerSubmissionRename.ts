import "server-only";

import { db, eq, isNull, ne, sql, type DbOrTx } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import { nameKeyOf } from "@/features/content/server";
import { uniqueDisplayName } from "@/features/documents/server";
import { siblingNames } from "@/features/sharing/server/file-requests/destination/access/viewerSubmissionNames";
import {
  clampName,
  resolveName,
  safeName,
} from "@/features/sharing/shared/file-requests/destination/folders/fileName.ts";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  lockPlacementParents,
  samePlacements,
  withDeadlockRetry,
} from "./viewerSubmissionShared";

type RenameOutcome =
  | {
      ok: true;
      documentId: string;
      name: string;
      prevName: string;
      renamed: boolean;
    }
  | { ok: false; code: "not_found" | "duplicate_name"; message: string };

const DUP_MSG =
  "A file with this name already exists. Choose a different name.";

export async function renameOwnedDoc(opts: {
  organizationId: string;
  documentId: string;
  name: string;
  parentId?: string | null | undefined;
  /** Ownership bind - preferred; omit only for trusted replace path after loadOwnedDoc. */
  linkId?: string | undefined;
  viewerId?: string | undefined;
  /** Default true - rename keeps original extension. */
  keepExt?: boolean | undefined;
  /** Default fail - replace uses "suffix" so content swap still succeeds. */
  onConflict?: "fail" | "suffix" | undefined;
  tx?: DbOrTx | undefined;
}): Promise<RenameOutcome> {
  const keepExt = opts.keepExt !== false;
  const onConflict = opts.onConflict ?? "fail";

  const run = async (tx: DbOrTx): Promise<RenameOutcome> => {
    // Canonical order: placement parent advisories before the document
    // row lock (syncPlacementNames takes the same advisories later).
    const snapshot = await tx
      .select({
        parentId: node.parentId,
        spaceType: node.spaceType,
        dataRoomId: node.dataRoomId,
        ownerId: node.ownerId,
      })
      .from(node)
      .where(
        andAll(
          eq(node.documentId, opts.documentId),
          eq(node.organizationId, opts.organizationId),
          eq(node.nodeType, "DOCUMENT"),
        ),
      );
    await lockPlacementParents(tx, opts.organizationId, snapshot);

    // Serialize renames of the same doc (and uniqueness checks) under lock.
    const locked = await tx
      .select({
        id: document.id,
        name: document.name,
      })
      .from(document)
      .where(
        andAll(
          eq(document.id, opts.documentId),
          eq(document.organizationId, opts.organizationId),
          eq(document.status, "active"),
          ...(opts.linkId ? [eq(document.sourceLinkId, opts.linkId)] : []),
          ...(opts.viewerId
            ? [eq(document.uploadedByViewerId, opts.viewerId)]
            : []),
          isNull(document.deletedAt),
        ),
      )
      .for("update");

    const row = locked[0];
    if (!row) {
      return { ok: false, code: "not_found", message: "Document not found" };
    }

    const freshPlacements = await tx
      .select({
        parentId: node.parentId,
        spaceType: node.spaceType,
        dataRoomId: node.dataRoomId,
        ownerId: node.ownerId,
      })
      .from(node)
      .where(
        andAll(
          eq(node.documentId, opts.documentId),
          eq(node.organizationId, opts.organizationId),
          eq(node.nodeType, "DOCUMENT"),
        ),
      );
    if (!samePlacements(snapshot, freshPlacements)) {
      // A move committed between snapshot and doc lock: the fresh parent
      // advisory (taken by syncPlacementNames) could invert lock order.
      // Caller-owned tx (replace) degrades to keep-name; own tx retries.
      if (opts.tx) {
        return {
          ok: false,
          code: "not_found",
          message: "Document changed concurrently",
        };
      }
      throw new ApiError({
        code: "conflict",
        message: "Document changed concurrently — please retry",
      });
    }

    const prevName = row.name;
    const placement =
      opts.parentId !== undefined
        ? { parentId: opts.parentId }
        : await tx.query.node.findFirst({
            columns: { parentId: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.documentId, opts.documentId),
                  eq(t.organizationId, opts.organizationId),
                  eq(t.spaceType, "LIBRARY"),
                  eq(t.nodeType, "DOCUMENT"),
                ),
            },
          });
    const parentId = placement?.parentId ?? null;
    let next = clampName(resolveName(prevName, safeName(opts.name), keepExt));

    if (next === prevName) {
      return {
        ok: true,
        documentId: opts.documentId,
        name: next,
        prevName,
        renamed: false,
      };
    }

    const used = await siblingNames(
      {
        organizationId: opts.organizationId,
        documentId: opts.documentId,
        parentId,
      },
      tx,
    );

    if (used.has(nameKeyOf(next))) {
      if (onConflict === "fail") {
        return { ok: false, code: "duplicate_name", message: DUP_MSG };
      }
      try {
        next = clampName(uniqueDisplayName(next, used));
      } catch {
        return { ok: false, code: "duplicate_name", message: DUP_MSG };
      }
    }

    const existing = await tx
      .select({ id: node.id })
      .from(node)
      .where(
        andAll(
          eq(node.organizationId, opts.organizationId),
          eq(node.spaceType, "LIBRARY"),
          eq(node.nodeType, "DOCUMENT"),
          parentId ? eq(node.parentId, parentId) : isNull(node.parentId),
          eq(node.status, "active"),
          ne(node.documentId, opts.documentId),
          sql`lower(${node.name}) = lower(${next})`,
        ),
      )
      .limit(1);

    if (existing[0]) {
      if (onConflict === "fail") {
        return { ok: false, code: "duplicate_name", message: DUP_MSG };
      }
      used.add(nameKeyOf(next));
      try {
        next = clampName(uniqueDisplayName(next, used));
      } catch {
        return { ok: false, code: "duplicate_name", message: DUP_MSG };
      }
    }

    if (next === prevName) {
      return {
        ok: true,
        documentId: opts.documentId,
        name: next,
        prevName,
        renamed: false,
      };
    }

    const updated = await tx
      .update(document)
      .set({ name: next, updatedAt: new Date() })
      .where(
        andAll(
          eq(document.id, opts.documentId),
          eq(document.organizationId, opts.organizationId),
          eq(document.status, "active"),
          ...(opts.linkId ? [eq(document.sourceLinkId, opts.linkId)] : []),
          ...(opts.viewerId
            ? [eq(document.uploadedByViewerId, opts.viewerId)]
            : []),
          isNull(document.deletedAt),
        ),
      )
      .returning({ id: document.id });

    if (updated.length === 0) {
      return { ok: false, code: "not_found", message: "Document not found" };
    }

    const { syncPlacementNames } = await import("@/features/content/server");
    await syncPlacementNames(tx, {
      documentId: opts.documentId,
      organizationId: opts.organizationId,
      name: next,
    });

    return {
      ok: true,
      documentId: opts.documentId,
      name: next,
      prevName,
      renamed: true,
    };
  };
  return opts.tx ? run(opts.tx) : withDeadlockRetry(() => db.transaction(run));
}
