"use client";

import { useMemo, useState } from "react";
import { Trans } from "@lingui/react/macro";

import {
  FOLDER_PICKER_SHELL_CLASS,
  FolderPickerEmptyState,
  FolderPickerTreeRootRow,
  FolderPickerTreeRow,
} from "@/features/folders/components/pickers/FolderPickerTreeRows";
import { FolderTreeSkeleton } from "@/features/folders/components/pickers/FolderTreeSkeleton";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import { expandExcludedFolderIds } from "./folderPickerExclusions";

export type FolderPickerNode = {
  id: string;
  name: string;
  parentId: string | null;
};

type FolderPickerStaticTreeProps = {
  folders: FolderPickerNode[];
  selectedFolderId: string | null;
  onSelectFolder: (id: string | null) => void;
  excludeFolderIds?: string[] | undefined;
  rootLabel: string;
  loading?: boolean | undefined;
  error?: boolean | undefined;
  /** When set, the empty state offers folder creation instead of a dead end. */
  onCreateFolderRequest?: (() => void) | undefined;
  /** Expand this folder (e.g. parent of a just-created folder) so it is visible. */
  expandFolderId?: string | null | undefined;
  /** Bump to re-run the expand when the same folder is targeted again. */
  expandSignal?: number | undefined;
};

export function FolderPickerStaticTree({
  folders,
  selectedFolderId,
  onSelectFolder,
  excludeFolderIds = [],
  rootLabel,
  loading = false,
  error = false,
  onCreateFolderRequest,
  expandFolderId = null,
  expandSignal = 0,
}: FolderPickerStaticTreeProps) {
  const childrenByParent = useMemo(() => {
    const ids = new Set(folders.map((folder) => folder.id));
    const map = new Map<string | null, FolderPickerNode[]>();
    for (const folder of folders) {
      const parentId =
        folder.parentId && ids.has(folder.parentId) ? folder.parentId : null;
      const list = map.get(parentId) ?? [];
      list.push(folder);
      map.set(parentId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
  }, [folders]);

  // The server tree expands excludes to the whole subtree; mirror that here
  // or a folder's own child is offered and then rejected.
  const excludedIds = useMemo(
    () => expandExcludedFolderIds(folders, excludeFolderIds),
    [excludeFolderIds, folders],
  );

  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const revealKey = expandFolderId ? `${expandFolderId}:${expandSignal}` : null;
  const [prevRevealKey, setPrevRevealKey] = useState(revealKey);
  if (revealKey !== prevRevealKey) {
    setPrevRevealKey(revealKey);
    if (revealKey && expandFolderId && !expanded.has(expandFolderId)) {
      setExpanded(new Set(expanded).add(expandFolderId));
    }
  }

  const renderFolder = (folder: FolderPickerNode, depth: number) => {
    const children = childrenByParent.get(folder.id) ?? [];
    const canExpand = children.length > 0;
    const isExpanded = expanded.has(folder.id);
    const isSelected = selectedFolderId === folder.id;
    const isExcluded = excludedIds.has(folder.id);

    return (
      <div key={folder.id}>
        <FolderPickerTreeRow
          name={folder.name}
          depth={depth}
          selected={isSelected}
          excluded={isExcluded}
          expanded={isExpanded}
          canExpand={canExpand}
          onToggleExpand={() => {
            setExpanded((prev) => {
              return toggleSetValue(prev, folder.id);
            });
          }}
          onSelect={(nextSelected) => {
            if (!isExcluded) {
              onSelectFolder(nextSelected ? folder.id : null);
            }
          }}
        />
        {isExpanded && children.length > 0 ? (
          <div>{children.map((child) => renderFolder(child, depth + 1))}</div>
        ) : null}
      </div>
    );
  };

  const roots = childrenByParent.get(null) ?? [];

  return (
    <div className={FOLDER_PICKER_SHELL_CLASS}>
      <FolderPickerTreeRootRow
        selected={selectedFolderId === null}
        label={rootLabel}
        onSelectRoot={() => onSelectFolder(null)}
      />
      {loading ? <FolderTreeSkeleton showRoot={false} embedded /> : null}
      {!loading ? roots.map((folder) => renderFolder(folder, 0)) : null}
      {!loading && roots.length === 0 && !error ? (
        onCreateFolderRequest ? (
          <FolderPickerEmptyState onCreateFolder={onCreateFolderRequest} />
        ) : (
          <div className="text-muted-foreground px-2 py-1 text-xs">
            <Trans>No folders</Trans>
          </div>
        )
      ) : null}
      {!loading && error ? (
        <div className="text-destructive px-2 py-1 text-xs">
          <Trans>Couldn&apos;t load folders</Trans>
        </div>
      ) : null}
    </div>
  );
}
