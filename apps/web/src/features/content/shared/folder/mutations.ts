import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  isDataroomScope,
  isPersonalScope,
  type ContentScope,
} from "@/features/content/shared/folder/scope.ts";
import {
  destroyLibraryNode,
  destroyRoomNode,
  mutateNodesSequential,
  patchLibraryNode,
  patchRoomNode,
  restoreLibraryNode,
  restoreRoomNode,
  trashLibraryNode,
  trashRoomNode,
} from "@/features/content/shared/nodes/service/helpers/restMutations.ts";
import { invalidateTreeSessions } from "@/features/content/shared/tree/treeSession.ts";
import { moveItemsToFolder } from "@/lib/actions/moveFolder";
import { moveDrItemsToFolder } from "@/lib/actions/moveFolderRoom";
import { permDeleteItems } from "@/lib/actions/permDelete";
import { permDeleteRoomItems } from "@/lib/actions/permDeleteRoom";
import { restoreItems } from "@/lib/actions/restore";
import { restoreDrItems } from "@/lib/actions/restoreRoom";
import { trashItems } from "@/lib/actions/trash";
import { trashDrItems } from "@/lib/actions/trashRoom";

export type ContentSelection = {
  documentIds?: string[] | undefined;
  folderIds?: string[] | undefined;
  /** Placement node ids - preferred door for `/api/v1/nodes` (+ room nodes). */
  nodeIds?: string[] | undefined;
};

export type ContentMutation = {
  success: boolean;
  error?: string | undefined;
  /** Stable code shared with the REST ActionOutcome. */
  code?: string | undefined;
  folderIds?: string[] | undefined;
  /** Per-placement results for batch writes. */
  completedNodeIds?: string[] | undefined;
  failedNodeIds?: string[] | undefined;
};

/** A folder was written: the cached trees may still show its old name. */
function dropTreesIfFoldersChanged(folderIds: string[]): void {
  if (folderIds.length > 0) {
    invalidateTreeSessions();
  }
}

export async function moveContentItems(
  scope: ContentScope,
  params: ContentSelection & { targetFolderId: string | null },
  translate: MsgTr,
): Promise<ContentMutation> {
  const documentIds = params.documentIds ?? [];
  const folderIds = params.folderIds ?? [];
  const nodeIds = params.nodeIds ?? [];

  if (isDataroomScope(scope)) {
    if (nodeIds.length > 0) {
      return mutateNodesSequential(
        nodeIds,
        (nodeId) =>
          patchRoomNode({
            dataRoomId: scope.dataroomId,
            nodeId,
            parentId: params.targetFolderId,
          }),
        translate,
      );
    }
    return moveDrItemsToFolder({
      documentIds,
      folderIds,
      targetFolderId: params.targetFolderId,
      dataRoomId: scope.dataroomId,
      organizationId: scope.organizationId,
    });
  }

  const personal = isPersonalScope(scope);
  if (nodeIds.length > 0) {
    return mutateNodesSequential(
      nodeIds,
      (nodeId) =>
        patchLibraryNode({
          nodeId,
          parentId: params.targetFolderId,
          space: personal ? "personal" : undefined,
        }),
      translate,
    );
  }
  if (personal) {
    return {
      success: false,
      error: translate(msg`Personal move requires node ids`),
    };
  }

  const result = await moveItemsToFolder({
    documentIds,
    folderIds,
    targetFolderId: params.targetFolderId,
    organizationId: scope.organizationId,
  });
  if (result.success) {
    dropTreesIfFoldersChanged(folderIds);
  }
  return result;
}

export async function trashContentItems(
  scope: ContentScope,
  params: ContentSelection,
  translate: MsgTr,
): Promise<ContentMutation> {
  const documentIds = params.documentIds ?? [];
  const folderIds = params.folderIds ?? [];
  const nodeIds = params.nodeIds ?? [];

  if (isDataroomScope(scope)) {
    if (nodeIds.length > 0) {
      return mutateNodesSequential(
        nodeIds,
        (nodeId) => trashRoomNode({ dataRoomId: scope.dataroomId, nodeId }),
        translate,
      );
    }
    const result = await trashDrItems({
      dataRoomId: scope.dataroomId,
      organizationId: scope.organizationId,
      documentIds,
      folderIds,
    });
    return { ...result, folderIds: result.trashedFolderIds ?? folderIds };
  }

  const personal = isPersonalScope(scope);
  if (nodeIds.length > 0) {
    return mutateNodesSequential(
      nodeIds,
      (nodeId) =>
        trashLibraryNode({
          nodeId,
          space: personal ? "personal" : undefined,
        }),
      translate,
    );
  }
  if (personal) {
    return {
      success: false,
      error: translate(msg`Personal trash requires node ids`),
    };
  }

  const result = await trashItems({
    organizationId: scope.organizationId,
    documentIds,
    folderIds,
  });
  if (result.success) {
    dropTreesIfFoldersChanged(folderIds);
  }
  return {
    success: result.success,
    error: result.error,
    code: result.code,
    folderIds: result.data?.trashedFolderIds ?? folderIds,
  };
}

export async function restoreContentItems(
  scope: ContentScope,
  params: ContentSelection,
  translate: MsgTr,
): Promise<ContentMutation> {
  const documentIds = params.documentIds ?? [];
  const folderIds = params.folderIds ?? [];
  const nodeIds = params.nodeIds ?? [];

  if (isDataroomScope(scope)) {
    if (nodeIds.length > 0) {
      return mutateNodesSequential(
        nodeIds,
        (nodeId) => restoreRoomNode({ dataRoomId: scope.dataroomId, nodeId }),
        translate,
      );
    }
    return restoreDrItems({
      dataRoomId: scope.dataroomId,
      organizationId: scope.organizationId,
      documentIds,
      folderIds,
    });
  }

  const personal = isPersonalScope(scope);
  if (nodeIds.length > 0) {
    return mutateNodesSequential(
      nodeIds,
      (nodeId) =>
        restoreLibraryNode({
          nodeId,
          space: personal ? "personal" : undefined,
        }),
      translate,
    );
  }
  if (personal) {
    return {
      success: false,
      error: translate(msg`Personal restore requires node ids`),
    };
  }

  const result = await restoreItems({
    organizationId: scope.organizationId,
    documentIds,
    folderIds,
  });
  if (result.success) {
    dropTreesIfFoldersChanged(folderIds);
  }
  return result;
}

export async function permDeleteContentItems(
  scope: ContentScope,
  params: ContentSelection,
  translate: MsgTr,
): Promise<ContentMutation> {
  const documentIds = params.documentIds ?? [];
  const folderIds = params.folderIds ?? [];
  const nodeIds = params.nodeIds ?? [];

  if (isDataroomScope(scope)) {
    if (nodeIds.length > 0) {
      return mutateNodesSequential(
        nodeIds,
        (nodeId) => destroyRoomNode({ dataRoomId: scope.dataroomId, nodeId }),
        translate,
      );
    }
    const result = await permDeleteRoomItems({
      dataRoomId: scope.dataroomId,
      organizationId: scope.organizationId,
      documentIds,
      folderIds,
    });
    if (!result.success) return { success: false, error: result.error };
    dropTreesIfFoldersChanged(folderIds);
    return {
      success: true,
      folderIds: result.data.folderIds,
    };
  }

  const personal = isPersonalScope(scope);
  if (nodeIds.length > 0) {
    return mutateNodesSequential(
      nodeIds,
      (nodeId) =>
        destroyLibraryNode({
          nodeId,
          space: personal ? "personal" : undefined,
        }),
      translate,
    );
  }
  if (personal) {
    return {
      success: false,
      error: translate(msg`Personal delete requires node ids`),
    };
  }

  const result = await permDeleteItems({
    organizationId: scope.organizationId,
    documentIds,
    folderIds,
  });
  if (result.success) {
    dropTreesIfFoldersChanged(folderIds);
  }
  return { ...result, folderIds: result.deletedFolderIds ?? folderIds };
}

export async function destroyContentItems(
  scope: ContentScope,
  params: ContentSelection,
  translate: MsgTr,
): Promise<ContentMutation> {
  const trashed = await trashContentItems(scope, params, translate);
  const trashedNodes = trashed.completedNodeIds;
  // Atomic paths report all-or-nothing; only the per-node path can partially
  // succeed. Never continue past a failure that committed nothing.
  if (!trashed.success && (trashedNodes?.length ?? 0) === 0) return trashed;

  // Only permanently delete placements that actually reached the trash.
  const deleteTarget: ContentSelection = trashedNodes
    ? { nodeIds: trashedNodes }
    : params;
  const deleted = await permDeleteContentItems(scope, deleteTarget, translate);
  if (deleted.success) return deleted;

  // Compensate only the rows that were trashed but not destroyed.
  const deletedNodes = new Set(deleted.completedNodeIds ?? []);
  const restoreNodes = (trashedNodes ?? []).filter(
    (nodeId) => !deletedNodes.has(nodeId),
  );
  if (restoreNodes.length > 0) {
    await restoreContentItems(scope, { nodeIds: restoreNodes }, translate);
  }
  return deleted;
}
