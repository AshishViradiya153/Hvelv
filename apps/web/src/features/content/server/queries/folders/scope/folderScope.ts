import "server-only";

import { eq, isNull, type SQL, type SQLWrapper } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { subtreeScopeSql } from "@/features/content/server/queries/shared/scopeSql";
import { isUuid } from "@/lib/utils/isUuid";

export type FolderScopeInput = {
  folderId?: string | null | undefined;
  name?: string | undefined;
  tagIds?: string[] | undefined;
  hasDocFilters?: boolean | undefined;
  hasCreatedAt?: boolean | undefined;
  organizationId?: string | undefined;
};

type FolderScopeDecision =
  | { kind: "rootChildren" }
  | { kind: "unscoped" }
  | { kind: "subtree"; folderId: string }
  | { kind: "direct"; folderId: string };

/** Classify root vs open-folder scoping (filters widen root to unscoped). */
function classifyFolderScope(input: FolderScopeInput): FolderScopeDecision {
  const openFolderId = input.folderId ?? null;
  const nameSearch = Boolean(input.name?.trim());
  const hasTags = (input.tagIds ?? []).some(isUuid);
  const hasCreatedAt = Boolean(input.hasCreatedAt);
  const rootWiden =
    nameSearch || hasTags || Boolean(input.hasDocFilters) || hasCreatedAt;

  if (openFolderId === null) {
    return rootWiden ? { kind: "unscoped" } : { kind: "rootChildren" };
  }
  if (nameSearch || hasTags || hasCreatedAt || Boolean(input.hasDocFilters)) {
    return { kind: "subtree", folderId: openFolderId };
  }
  return { kind: "direct", folderId: openFolderId };
}

function folderScopePredicate(
  decision: FolderScopeDecision,
  parentCol: SQLWrapper = node.parentId,
  organizationId?: string | undefined,
): SQL | null {
  switch (decision.kind) {
    case "rootChildren":
      return isNull(parentCol);
    case "unscoped":
      return null;
    case "subtree":
      if (!organizationId) {
        throw new Error("subtree folder scope requires organizationId");
      }
      return subtreeScopeSql(parentCol, decision.folderId, organizationId);
    case "direct":
      return eq(parentCol, decision.folderId);
  }
}

export function resolveFolderScope(
  input: FolderScopeInput & { parentCol?: SQLWrapper | undefined },
): SQL | null {
  return folderScopePredicate(
    classifyFolderScope(input),
    input.parentCol ?? node.parentId,
    input.organizationId,
  );
}
