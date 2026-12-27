import "server-only";

import { parseParentInput } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";
import type { UpdateMode } from "@/features/sharing/shared/file-requests/permissions/managePerms.ts";

type TusMeta = Record<string, unknown> | undefined;

/** Trimmed non-empty meta value, or null: Uppy turns cleared fields into the text "null"/"undefined". */
const CLEARED_META = new Set(["", "null", "undefined"]);

function metaText(metadata: TusMeta, key: string): string | null {
  const value = metadata?.[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return CLEARED_META.has(trimmed) ? null : trimmed;
}

function parseUpdateMode(mode: unknown): UpdateMode | null {
  if (typeof mode === "string") {
    const normalized = mode.trim().toLowerCase();
    if (normalized === "replace" || normalized === "version") return normalized;
  }
  return null;
}

/** File name from create-time TUS meta (plan gate fail-fast). */
export function fileNameFromTusMetadata(metadata: TusMeta): string | null {
  return metaText(metadata, "filename");
}

export type TusCreateInput = {
  fileName: string | null;
  relativePath: string | null;
  targetParentId: string | null;
  boardItemId: string | null;
  /** A request only: ownership is checked against the session's visitor. */
  update: { replaceDocumentId: string | null; updateMode: UpdateMode | null };
};

/** Single create-time parser for namingFunction + ensureTusPending. */
export function parseTusCreateInput(metadata: TusMeta): TusCreateInput {
  return {
    fileName: fileNameFromTusMetadata(metadata),
    relativePath: metaText(metadata, "relativePath"),
    targetParentId: parseParentNodeIdInput(
      metaText(metadata, "targetParentId") ?? "",
    ),
    boardItemId: metaText(metadata, "boardItemId"),
    update: {
      replaceDocumentId: parseParentNodeIdInput(
        metaText(metadata, "replaceDocumentId") ?? "",
      ),
      updateMode: parseUpdateMode(metadata?.["updateMode"]),
    },
  };
}

/** Trim-or-null for node-id inputs (root sentinels / malformed → dest root). */
export function parseParentNodeIdInput(nodeId: string): string | null {
  return parseParentInput(nodeId) ?? null;
}

// Resolve replace/version from pending only; never trust finish-time client meta.
export function resolvePendingFileUpdate(pending: {
  replaceDocumentId?: string | null | undefined;
  updateMode?: UpdateMode | null | undefined;
}): {
  replaceDocumentId: string | null;
  updateMode: UpdateMode | null;
} {
  const replaceDocumentId = pending.replaceDocumentId?.trim() || null;
  if (!replaceDocumentId) {
    return { replaceDocumentId: null, updateMode: null };
  }
  return {
    replaceDocumentId,
    updateMode: pending.updateMode === "version" ? "version" : "replace",
  };
}
