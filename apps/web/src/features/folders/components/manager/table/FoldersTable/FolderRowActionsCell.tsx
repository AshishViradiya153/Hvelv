"use client";

import { ContextMenuContent } from "@hvelv/ui/components/contextMenu";

import { RowActionContextMenuItems } from "@/components/common/forms/RowActionContextMenuItems";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";

import { type TableFolder } from ".";
import { useFolderRowActions } from "../../hooks/useFolderRowActions";

interface FolderRowActionsCellProps {
  folder: TableFolder;
  rowActions: ReturnType<typeof useFolderRowActions>;
}

/** Right-click menu: identical options + dispatch to the `...` cell menu. */
export function FolderRowContextMenuContent({
  folder,
  rowActions,
}: FolderRowActionsCellProps) {
  return (
    <ContextMenuContent>
      <RowActionContextMenuItems
        options={rowActions.getRowActionOptions(folder)}
        onAction={(action) => rowActions.handleFolderAction(action, folder)}
      />
    </ContextMenuContent>
  );
}

export function FolderRowActionsCell({
  folder,
  rowActions,
}: FolderRowActionsCellProps) {
  return (
    <div className="flex justify-center">
      <RowActionsMenu
        options={rowActions.getRowActionOptions(folder)}
        onAction={(action) => {
          if (action) {
            rowActions.handleFolderAction(action, folder);
          }
        }}
      />
    </div>
  );
}
