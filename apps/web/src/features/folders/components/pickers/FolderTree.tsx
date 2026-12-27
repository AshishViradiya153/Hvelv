"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  FOLDER_PICKER_SHELL_CLASS,
  FolderPickerTreeRootRow,
  FolderPickerTreeRow,
} from "@/features/folders/components/pickers/FolderPickerTreeRows";
import type { FolderTreeNode } from "@/lib/types/folderTree";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

interface FolderTreeProps {
  folders: FolderTreeNode[];
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  excludeFolderIds?: string[] | undefined;
  rootLabel?: string | undefined;
  isLoading?: boolean | undefined;
}

export function FolderTree({
  folders,
  selectedFolderId,
  onSelectFolder,
  excludeFolderIds = [],
  rootLabel,
  isLoading = false,
}: FolderTreeProps) {
  const { t } = useLingui();
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((prev) => {
      return toggleSetValue(prev, folderId);
    });
  };

  const renderFolder = (folder: FolderTreeNode, depth: number = 0) => {
    const isExpanded = expandedFolders.has(folder.id);
    const hasChildren = Boolean(folder.children && folder.children.length > 0);
    const isSelected = selectedFolderId === folder.id;
    const isExcluded = excludeFolderIds.includes(folder.id);

    return (
      <div key={folder.id}>
        <FolderPickerTreeRow
          name={folder.name}
          depth={depth}
          selected={isSelected}
          excluded={isExcluded}
          expanded={isExpanded}
          canExpand={hasChildren}
          onToggleExpand={() => toggleFolder(folder.id)}
          onSelect={(nextSelected) => {
            if (!isExcluded && !isLoading) {
              onSelectFolder(nextSelected ? folder.id : null);
            }
          }}
          disabled={isLoading}
        />
        {hasChildren && isExpanded ? (
          <div>
            {folder.children?.map((child) => renderFolder(child, depth + 1))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className={FOLDER_PICKER_SHELL_CLASS} aria-busy={isLoading}>
      <FolderPickerTreeRootRow
        selected={selectedFolderId === null}
        label={rootLabel ?? t`Root (No folder)`}
        onSelectRoot={() => {
          if (!isLoading) onSelectFolder(null);
        }}
        disabled={isLoading}
      />
      {folders.map((folder) => renderFolder(folder))}
    </div>
  );
}
