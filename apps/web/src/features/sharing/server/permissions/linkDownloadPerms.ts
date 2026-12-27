import "server-only";

import { db } from "@hvelv/db";

import { resolveEffectivePerms } from "@/features/sharing/server/permissions/effectivePerms";

export async function resolveLinkDownloads(params: {
  linkId: string;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  viewGroupId: string | null;
  linkGroupId: string | null;
  dataRoomId: string;
  nodeIds?: string[] | undefined;
  linkAllowDownload?: boolean | undefined;
  downloadOnlyByNodeId?: Map<string, boolean> | undefined;
}): Promise<{
  documentPermissionMap: Map<string, boolean>;
  folderPermissionMap: Map<string, boolean>;
  documentViewMap: Map<string, boolean>;
  folderViewMap: Map<string, boolean>;
}> {
  const nodeIds = params.nodeIds ?? [];

  const perms = await resolveEffectivePerms(db, {
    dataRoomId: params.dataRoomId,
    nodeIds,
    linkId: params.linkId,
    audienceType: params.audienceType,
    linkGroupId: params.linkGroupId,
    viewGroupId: params.viewGroupId,
    linkAllowDownload: params.linkAllowDownload === true,
    downloadOnlyByNodeId: params.downloadOnlyByNodeId,
  });

  const downloadById = new Map<string, boolean>();
  const viewById = new Map<string, boolean>();
  for (const nodeId of nodeIds) {
    const effective = perms.get(nodeId);
    downloadById.set(nodeId, effective?.canDownload === true);
    viewById.set(nodeId, effective?.canView === true);
  }

  return {
    documentPermissionMap: new Map(downloadById),
    folderPermissionMap: new Map(downloadById),
    documentViewMap: new Map(viewById),
    folderViewMap: new Map(viewById),
  };
}

export type TreeNode = { id: string; parentId: string | null };

export type TreeVisibility = {
  /** Nodes whose own permission row is an explicit deny. */
  hiddenIds: Set<string>;
  /** Nearest visible ancestor: an allowed descendant of a hidden folder
   *  re-parents instead of disappearing with it. */
  effectiveParentId: (parentId: string | null) => string | null;
};

export function resolveTreeVisibility(
  nodes: TreeNode[],
  canFlagById: Map<string, boolean>,
): TreeVisibility {
  const hiddenIds = new Set<string>();
  const parentById = new Map<string, string | null>();
  for (const node of nodes) {
    parentById.set(node.id, node.parentId);
    if (canFlagById.get(node.id) === false) hiddenIds.add(node.id);
  }
  const effectiveParentId = (parentId: string | null): string | null => {
    let current = parentId;
    const seen = new Set<string>();
    while (current && hiddenIds.has(current) && !seen.has(current)) {
      seen.add(current);
      current = parentById.get(current) ?? null;
    }
    return current;
  };
  return { hiddenIds, effectiveParentId };
}
