import "server-only";

import { db, eq } from "@hvelv/db";

import type { NodeScope } from "@/features/content/server/nodes/ordering";
import {
  createNode,
  mapNodeWriteError,
} from "@/features/content/server/nodes/service";
import { lockWritableRoomTx } from "@/features/datarooms/server";
import { ApiError } from "@/lib/api/errors";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";

export type SectionDedupeMode = "reject" | "auto-rename";

type CreateSectionError =
  | "parent_not_found"
  | "conflict"
  | "invalid_placement"
  | "dataroom_only"
  | "failed";

export type NewSection =
  | {
      ok: true;
      data: {
        id: string;
        name: string;
        parentId: string | null;
        nodeType: "SECTION";
        createdAt: Date | undefined;
        updatedAt: Date | undefined;
      };
    }
  | { ok: false; error: CreateSectionError };

const DEFAULT_SECTION_NAME = "Untitled Section";

export async function createSection(params: {
  scope: NodeScope;
  parentId?: string | null | undefined;
  name?: string | null | undefined;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  actorId: string;
  status?: FolderDbStatus | undefined;
  dedupe?: SectionDedupeMode | undefined;
}): Promise<NewSection> {
  if (params.scope.spaceType !== "DATAROOM") {
    return { ok: false, error: "dataroom_only" };
  }
  const { dataRoomId } = params.scope;

  const parentId = params.parentId ?? null;
  const status = params.status ?? "active";
  const dedupe = params.dedupe ?? "auto-rename";
  const desired = (params.name?.trim() || DEFAULT_SECTION_NAME).trim();
  if (!desired) return { ok: false, error: "failed" };

  if (params.beforeNodeId && params.afterNodeId) {
    return { ok: false, error: "invalid_placement" };
  }

  if (parentId) {
    const parent = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, parentId),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, status),
            eq(t.spaceType, "DATAROOM"),
            eq(t.dataRoomId, dataRoomId),
          ),
      },
    });
    if (!parent) return { ok: false, error: "parent_not_found" };
  }

  try {
    const created = await db.transaction(async (tx) => {
      // Serialize against a concurrent archive (folder-create parity).
      await lockWritableRoomTx(tx, dataRoomId, params.scope.organizationId);
      const id = await createNode(tx, {
        scope: params.scope,
        nodeType: "SECTION",
        parentId,
        name: desired,
        status,
        beforeNodeId: params.beforeNodeId,
        afterNodeId: params.afterNodeId,
        actorId: params.actorId,
        nameMode: dedupe === "auto-rename" ? "auto" : "reject",
      });
      const row = await tx.query.node.findFirst({
        columns: { name: true, createdAt: true, updatedAt: true },
        where: { RAW: (t) => eq(t.id, id) },
      });
      return {
        id,
        name: row?.name ?? desired,
        createdAt: row?.createdAt,
        updatedAt: row?.updatedAt,
      };
    });
    return {
      ok: true,
      data: {
        id: created.id,
        name: created.name,
        parentId,
        nodeType: "SECTION",
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      },
    };
  } catch (err) {
    const mapped = mapNodeWriteError(err);
    if (mapped) return { ok: false, error: mapped };
    if (err instanceof ApiError && err.code === "not_found") {
      return { ok: false, error: "parent_not_found" };
    }
    return { ok: false, error: "failed" };
  }
}
