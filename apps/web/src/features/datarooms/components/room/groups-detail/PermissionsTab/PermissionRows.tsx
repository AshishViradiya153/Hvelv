"use client";

import { useLingui } from "@lingui/react/macro";

import { File, Folder, FolderOpen } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { cn } from "@hvelv/ui/lib/utils";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";

import { PermissionToggles } from "./PermissionToggles";
import type { FileOrFolder } from "./types";

interface FolderPermissionRowProps {
  folder: FileOrFolder;
  depth: number;
  parentPath: string;
  expandedFolders: Set<string>;
  readOnly: boolean;
  onToggleFolder: (folderId: string) => void;
  onUpdatePermissions: (id: string, values: string[]) => void;
  renderChild: (
    item: FileOrFolder,
    depth: number,
    path: string,
  ) => React.ReactNode;
}

export function FolderPermissionRow({
  folder,
  depth,
  parentPath,
  expandedFolders,
  readOnly,
  onToggleFolder,
  onUpdatePermissions,
  renderChild,
}: FolderPermissionRowProps) {
  const { t } = useLingui();

  const itemPath = parentPath
    ? `${parentPath}/folder:${folder.id}`
    : `folder:${folder.id}`;
  const isExpanded = expandedFolders.has(folder.id);
  const hasChildren = folder.subItems && folder.subItems.length > 0;

  return (
    <div>
      <div
        className={cn(
          "hover:bg-muted flex items-center gap-2 rounded-md px-2 py-1.5",
        )}
        style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
      >
        {hasChildren ? (
          <ExpandRowCell
            isExpanded={isExpanded}
            canExpand
            onToggle={(e) => {
              e.stopPropagation();
              onToggleFolder(folder.id);
            }}
          />
        ) : (
          <div className="w-4" />
        )}
        {isExpanded ? (
          <FolderOpen className="text-muted-foreground h-4 w-4 shrink-0" />
        ) : (
          <Folder className="text-muted-foreground h-4 w-4 shrink-0" />
        )}
        <span className="text-muted-foreground flex min-w-0 flex-1 items-center text-sm">
          <ScrollText>{folder.name}</ScrollText>
          {folder.permissions.partialView && (
            <span className="text-muted-foreground ml-1 shrink-0 text-xs">
              {t`(partial)`}
            </span>
          )}
        </span>
        <PermissionToggles
          permissions={folder.permissions}
          readOnly={readOnly}
          onValueChange={(values) => onUpdatePermissions(folder.id, values)}
        />
      </div>
      {hasChildren && isExpanded && (
        <div>
          {folder.subItems?.map((item) =>
            renderChild(item, depth + 1, itemPath),
          )}
        </div>
      )}
    </div>
  );
}

interface DocumentPermissionRowProps {
  doc: FileOrFolder;
  depth: number;
  readOnly: boolean;
  onUpdatePermissions: (id: string, values: string[]) => void;
}

export function DocumentPermissionRow({
  doc,
  depth,
  readOnly,
  onUpdatePermissions,
}: DocumentPermissionRowProps) {
  return (
    <div
      className={cn(
        "hover:bg-muted flex items-center gap-2 rounded-md px-2 py-1.5",
      )}
      style={{ paddingLeft: `${depth * 1.5 + 1.5}rem` }}
    >
      <div className="w-4" />
      <File className="text-muted-foreground h-4 w-4 shrink-0" />
      <span className="text-muted-foreground min-w-0 flex-1 text-sm">
        <ScrollText>{doc.name}</ScrollText>
      </span>
      <PermissionToggles
        permissions={doc.permissions}
        readOnly={readOnly}
        onValueChange={(values) => onUpdatePermissions(doc.id, values)}
      />
    </div>
  );
}
