import { defined } from "@/lib/defined";

import "server-only";

import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import type { BoardItemActionType } from "@/features/datarooms/schemas/board";

const DATAROOM_SUBFOLDER_LABEL = "Data room (root)";
type ActionRow = {
  type: BoardItemActionType;
  linkName: string | null;
  linkUrl: string | null;
  documentId: string | null;
  document: {
    id: string;
    name: string;
  } | null;
  uploadNodeId: string | null;
  uploadNode: {
    id: string;
    name: string;
    parentId: string | null;
  } | null;
};
export function mapBoardItemAction(
  action: ActionRow | null | undefined,
  folderLabels?: Map<string, string>,
): BoardItemAction | null {
  if (!action) return null;
  switch (action.type) {
    case "LINK": {
      const name =
        typeof action.linkName === "string" ? action.linkName.trim() : "";
      const url =
        typeof action.linkUrl === "string" ? action.linkUrl.trim() : "";
      if (!name || !url) return null;
      return {
        type: "LINK",
        linkName: name,
        linkUrl: url,
      };
    }
    case "FILE_DOWNLOAD":
      if (!action.documentId || !action.document) return null;
      return {
        type: "FILE_DOWNLOAD",
        documentId: action.document.id,
        documentName: action.document.name,
      };
    case "FILE_UPLOAD":
      if (action.uploadNodeId && !action.uploadNode) return null;
      return {
        type: "FILE_UPLOAD",
        uploadNodeId: action.uploadNodeId,
        uploadFolderName:
          action.uploadNodeId === null
            ? DATAROOM_SUBFOLDER_LABEL
            : (folderLabels?.get(defined(action.uploadNode).id) ??
              defined(action.uploadNode).name),
      };
  }
}
