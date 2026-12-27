import "server-only";

import type { DbOrTx } from "@hvelv/db";

import {
  resolveNearestAncestorPerms,
  type PermissionRow,
} from "@/features/sharing/server/permissions/ancestorPerms";
import { resolveNodePerm } from "@/features/sharing/server/permissions/effectivePerm";
import type { PermEffective } from "@/features/sharing/shared/permissions/permsTypes";

export type EffectivePermsInput = {
  dataRoomId: string;
  nodeIds: string[];
  linkId: string;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  linkGroupId?: string | null | undefined;
  /** The viewer's group session, when one exists. */
  viewGroupId?: string | null | undefined;
  linkAllowDownload: boolean;
  downloadOnlyByNodeId?: ReadonlyMap<string, boolean> | undefined;
  isPreview?: boolean | undefined;
  parentCache?: Map<string, string | null> | undefined;
  permissionRows?:
    ReadonlyMap<string, ReadonlyArray<PermissionRow>> | undefined;
};

export type NodeEffectivePerm = {
  canView: boolean;
  canDownload: boolean;
  /** Which layer decided these flags (drives the matrix tooltip). */
  source: PermEffective["source"];
};

/** One composition: nearest link/group ancestor rows per placement, then `resolveNodePerm`. */
export async function resolveEffectivePerms(
  client: DbOrTx,
  input: EffectivePermsInput,
): Promise<Map<string, NodeEffectivePerm>> {
  const groupId =
    input.audienceType === "GROUP"
      ? (input.linkGroupId ?? input.viewGroupId ?? null)
      : null;

  const [linkByNode, groupByNode] = await Promise.all([
    resolveNearestAncestorPerms(client, {
      dataRoomId: input.dataRoomId,
      nodeIds: input.nodeIds,
      grantee: { ownerType: "LINK", linkId: input.linkId },
      parentCache: input.parentCache,
      permissionRows: input.permissionRows,
    }),
    groupId
      ? resolveNearestAncestorPerms(client, {
          dataRoomId: input.dataRoomId,
          nodeIds: input.nodeIds,
          grantee: { ownerType: "GROUP", groupId },
          parentCache: input.parentCache,
          permissionRows: input.permissionRows,
        })
      : Promise.resolve(new Map()),
  ]);

  return composeEffectivePerms({
    nodeIds: input.nodeIds,
    linkByNode,
    groupByNode,
    audienceType: input.audienceType,
    linkAllowDownload: input.linkAllowDownload,
    downloadOnlyByNodeId: input.downloadOnlyByNodeId,
    isPreview: input.isPreview,
  });
}

/** Pure composition step shared by enforcement and the permission grid. */
export function composeEffectivePerms(input: {
  nodeIds: readonly string[];
  linkByNode: ReadonlyMap<string, { canView: boolean; canDownload: boolean }>;
  groupByNode: ReadonlyMap<string, { canView: boolean; canDownload: boolean }>;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  linkAllowDownload: boolean;
  downloadOnlyByNodeId?: ReadonlyMap<string, boolean> | undefined;
  isPreview?: boolean | undefined;
}): Map<string, NodeEffectivePerm> {
  const result = new Map<string, NodeEffectivePerm>();
  for (const nodeId of input.nodeIds) {
    const linkRow = input.linkByNode.get(nodeId) ?? null;
    // TEAM/GENERAL links never consult group rows, even if a caller passes them.
    const groupRow =
      input.audienceType === "GROUP"
        ? (input.groupByNode.get(nodeId) ?? null)
        : null;

    if (
      (linkRow && !linkRow.canView && !linkRow.canDownload) ||
      (!linkRow && groupRow && !groupRow.canView && !groupRow.canDownload)
    ) {
      result.set(nodeId, {
        canView: false,
        canDownload: false,
        source: linkRow ? "link_permission" : "group_permission",
      });
      continue;
    }

    const effective = resolveNodePerm({
      linkRow,
      groupRow,
      audienceType: input.audienceType,
      linkAllowDownload: input.linkAllowDownload,
      downloadOnly: input.downloadOnlyByNodeId?.get(nodeId) === true,
      isPreview: input.isPreview,
    });
    result.set(nodeId, {
      canView: effective.canView,
      canDownload: effective.canDownload,
      source: effective.source,
    });
  }
  return result;
}

const SOURCE_RANK: Record<PermEffective["source"], number> = {
  link_permission: 0,
  group_permission: 1,
  download_only: 2,
  link_allow_download: 3,
  default: 4,
};

export function aggregateNodePerms(
  perms: ReadonlyMap<string, NodeEffectivePerm>,
  nodeIds: readonly string[],
): NodeEffectivePerm {
  let canView = false;
  let canDownload = false;
  const present: NodeEffectivePerm[] = [];
  for (const nodeId of nodeIds) {
    const perm = perms.get(nodeId);
    if (!perm) continue;
    present.push(perm);
    canView = canView || perm.canView;
    canDownload = canDownload || perm.canDownload;
  }
  const winning = canView ? present.filter((p) => p.canView) : present;
  let source: PermEffective["source"] = "default";
  let best = Number.POSITIVE_INFINITY;
  for (const perm of winning) {
    const rank = SOURCE_RANK[perm.source];
    if (rank < best) {
      best = rank;
      source = perm.source;
    }
  }
  return { canView, canDownload, source };
}
