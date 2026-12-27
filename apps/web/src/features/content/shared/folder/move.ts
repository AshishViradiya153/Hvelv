import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import type {
  MoveDragPayload,
  MoveFolderTarget,
} from "@hvelv/ui/components/dataTable/contentMoveDnd";

import type { ContentFilter } from "@/lib/constants/content";

export const CONTENT_MOVE_ROOT_TARGET: MoveFolderTarget = {
  id: null,
};

type SuccessListener = () => void;

const successListeners = new Set<SuccessListener>();

export function isContentMoveEnabled(activeFilter: ContentFilter): boolean {
  return activeFilter !== "deleted";
}

export function subscribeContentMoveSuccess(
  listener: SuccessListener,
): () => void {
  successListeners.add(listener);
  return () => {
    successListeners.delete(listener);
  };
}

export function notifyContentMoveSuccess(): void {
  for (const listener of successListeners) {
    listener();
  }
}

export function resolveContentMoveIds(
  payload: MoveDragPayload,
  targetFolderId: string | null,
): { folderIds: string[]; documentIds: string[]; nodeIds: string[] } {
  const folderIds: string[] = [];
  const documentIds: string[] = [];
  const nodeIds: string[] = [];
  for (const item of payload.items) {
    if (item.itemType === "folder" && item.id !== targetFolderId) {
      folderIds.push(item.id);
      nodeIds.push(item.nodeId ?? item.id);
    } else if (item.itemType === "document") {
      documentIds.push(item.id);
      if (item.nodeId) nodeIds.push(item.nodeId);
    }
  }

  return { folderIds, documentIds, nodeIds };
}

export function canDropContentMoveOnFolder(
  payload: MoveDragPayload,
  target: MoveFolderTarget,
  translate: MsgTr,
  isDescendantOf?: (ancestorId: string, nodeId: string) => boolean,
): { valid: boolean; reason?: string | undefined } {
  const { folderIds, documentIds } = resolveContentMoveIds(payload, target.id);

  if (folderIds.length === 0 && documentIds.length === 0) {
    return { valid: false, reason: translate(msg`No items to move`) };
  }

  for (const item of payload.items) {
    if (item.itemType !== "folder") continue;
    if (target.id !== null && item.id === target.id) {
      return {
        valid: false,
        reason: translate(msg`Cannot move a folder into itself`),
      };
    }
    // Preemption only: the server's moveNode cycle guard is authoritative.
    if (target.id !== null && isDescendantOf?.(item.id, target.id)) {
      return {
        valid: false,
        reason: translate(msg`Cannot move a folder into its own subfolder`),
      };
    }
  }

  return { valid: true };
}
