"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Download,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
} from "@hvelv/ui/components/icons";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";
import { cn } from "@hvelv/ui/lib/utils";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";

import { DocumentRow } from "./DocumentRow";
import type { FileOrFolder } from "./types";

interface FolderRowProps {
  folder: FileOrFolder;
  depth: number;
  itemPath: string;
  expandedFolders: Set<string>;
  onToggleFolder: (folderId: string) => void;
  onUpdatePermissions: (id: string, newPermissions: string[]) => void;
  disabled?: boolean | undefined;
}

export function FolderRow({
  folder,
  depth,
  itemPath,
  expandedFolders,
  onToggleFolder,
  onUpdatePermissions,
  disabled = false,
}: FolderRowProps) {
  const { t } = useLingui();
  const isExpanded = expandedFolders.has(folder.id);
  const hasChildren = folder.subItems && folder.subItems.length > 0;

  const handleValueChange = (value: string[]) => {
    onUpdatePermissions(folder.id, value);
  };

  const activePermissions: string[] = [];
  for (const [key, value] of Object.entries(folder.permissions)) {
    if (key === "partialView" || key === "partialDownload") continue;
    if (value === true) activePermissions.push(key);
  }

  return (
    <div key={itemPath}>
      <div
        className={cn(
          "hover:bg-muted flex items-center gap-2 rounded-md px-2 py-1.5",
        )}
        style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
      >
        {hasChildren ? (
          <ExpandRowCell
            isExpanded={isExpanded}
            canExpand={hasChildren}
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
        <span className="text-muted-foreground flex-1 truncate text-sm">
          {folder.name}
          {folder.permissions.partialView && (
            <span className="text-muted-foreground ml-1 text-xs">
              {t`(partial)`}
            </span>
          )}
        </span>
        <ToggleGroup
          type="multiple"
          value={activePermissions}
          onValueChange={handleValueChange}
          disabled={disabled}
        >
          <ToggleGroupItem
            value="view"
            aria-label={t`Toggle view`}
            size="sm"
            className={cn(
              "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
              folder.permissions.view || folder.permissions.partialView
                ? folder.permissions.partialView
                  ? "bg-primary/50 text-primary-foreground data-[state=on]:bg-primary/50 data-[state=on]:text-primary-foreground"
                  : "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
            )}
            tooltip={
              folder.permissions.partialView
                ? t`Some children have view permission`
                : folder.permissions.view
                  ? t`View enabled`
                  : t`View disabled`
            }
          >
            {folder.permissions.view || folder.permissions.partialView ? (
              <Eye className="h-4 w-4" />
            ) : (
              <EyeOff className="h-4 w-4" />
            )}
          </ToggleGroupItem>
          <div className="bg-border h-4 w-px" />
          <ToggleGroupItem
            value="download"
            aria-label={t`Toggle download`}
            size="sm"
            className={cn(
              "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
              folder.permissions.download || folder.permissions.partialDownload
                ? folder.permissions.partialDownload
                  ? "bg-primary/50 text-primary-foreground data-[state=on]:bg-primary/50 data-[state=on]:text-primary-foreground"
                  : "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
            )}
            tooltip={
              folder.permissions.partialDownload
                ? t`Some children have download permission`
                : folder.permissions.download
                  ? t`Download enabled`
                  : t`Download disabled`
            }
          >
            {folder.permissions.download ||
            folder.permissions.partialDownload ? (
              <Download className="h-4 w-4" />
            ) : (
              <Download className="h-4 w-4 opacity-50" />
            )}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {hasChildren && isExpanded && (
        <div>
          {folder.subItems?.map((item) =>
            item.itemType === "folder" ? (
              <FolderRow
                key={`${itemPath}/folder:${item.id}`}
                folder={item}
                depth={depth + 1}
                itemPath={`${itemPath}/folder:${item.id}`}
                expandedFolders={expandedFolders}
                onToggleFolder={onToggleFolder}
                onUpdatePermissions={onUpdatePermissions}
                disabled={disabled}
              />
            ) : (
              <DocumentRow
                key={`${itemPath}/doc:${item.id}`}
                doc={item}
                depth={depth + 1}
                itemPath={`${itemPath}/doc:${item.id}`}
                onUpdatePermissions={onUpdatePermissions}
                disabled={disabled}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}
