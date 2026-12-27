"use client";

import { useCallback } from "react";

import { cn } from "@hvelv/ui/lib/utils";

import type { FolderNode } from "@/features/folders/shared/paths/folderStructure.ts";

import { FolderItem } from "./FolderItem";

interface FolderStructureTreeProps {
  structure: FolderNode;
  onStructureChange: (structure: FolderNode) => void;
  editable?: boolean | undefined;
  className?: string | undefined;
}

export function FolderStructureTree({
  structure,
  onStructureChange,
  editable = true,
  className,
}: FolderStructureTreeProps) {
  const handleRootUpdate = useCallback(
    (updated: FolderNode) => {
      onStructureChange(updated);
    },
    [onStructureChange],
  );

  return (
    <div
      className={cn(
        "bg-muted/30 max-h-[500px] overflow-y-auto rounded-lg border p-2",
        className,
      )}
    >
      <div className="space-y-1">
        <FolderItem
          node={structure}
          level={0}
          onUpdate={handleRootUpdate}
          editable={editable}
        />
      </div>
    </div>
  );
}
