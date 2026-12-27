"use client";

import type { FolderNode } from "@/features/folders/shared/paths/folderStructure.ts";

import { FolderItem } from "./FolderItem";

interface FolderItemChildrenProps {
  node: FolderNode;
  level: number;
  pathPrefix?: string | undefined;
  isExpanded: boolean;
  onUpdate: (index: number, updated: FolderNode) => void;
  onDelete: (index: number) => void;
  editable: boolean;
  newChildIndex: number | null;
}

export function FolderItemChildren({
  node,
  level,
  pathPrefix,
  isExpanded,
  onUpdate,
  onDelete,
  editable,
  newChildIndex,
}: FolderItemChildrenProps) {
  const hasChildren = node.children && node.children.length > 0;
  const children = node.children ?? [];

  return (
    <>
      {isExpanded && hasChildren && (
        <div className="grid">
          <div className="overflow-hidden">
            {(() => {
              const siblingNameCounts = new Map<string, number>();
              for (const child of children) {
                const key = child.name.trim().toLowerCase();
                if (!key) continue;
                siblingNameCounts.set(
                  key,
                  (siblingNameCounts.get(key) ?? 0) + 1,
                );
              }

              return children.map((child, index) => {
                const childPath = pathPrefix
                  ? `${pathPrefix}/${child.name}`
                  : child.name;
                return (
                  <FolderItem
                    key={childPath}
                    node={child}
                    level={level + 1}
                    pathPrefix={childPath}
                    onUpdate={(updated) => onUpdate(index, updated)}
                    onDelete={() => onDelete(index)}
                    editable={editable}
                    isNewChild={newChildIndex === index}
                    siblingNameCounts={siblingNameCounts}
                  />
                );
              });
            })()}
          </div>
        </div>
      )}
    </>
  );
}
