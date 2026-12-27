"use client";

import { useLingui } from "@lingui/react/macro";

import { Download, Eye, EyeOff, File } from "@hvelv/ui/components/icons";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";
import { cn } from "@hvelv/ui/lib/utils";

import type { FileOrFolder } from "./types";

interface DocumentRowProps {
  doc: FileOrFolder;
  depth: number;
  itemPath: string;
  onUpdatePermissions: (id: string, newPermissions: string[]) => void;
  disabled?: boolean | undefined;
}

export function DocumentRow({
  doc,
  depth,
  itemPath,
  onUpdatePermissions,
  disabled = false,
}: DocumentRowProps) {
  const { t } = useLingui();

  const handleValueChange = (value: string[]) => {
    onUpdatePermissions(doc.id, value);
  };

  const locations = doc.locationCount ?? 0;

  const activePermissions: string[] = [];
  for (const [key, value] of Object.entries(doc.permissions)) {
    if (key === "partialView" || key === "partialDownload") continue;
    if (value === true) activePermissions.push(key);
  }

  return (
    <div
      key={itemPath}
      className={cn(
        "hover:bg-muted flex items-center gap-2 rounded-md px-2 py-1.5",
      )}
      style={{ paddingLeft: `${depth * 1.5 + 1.5}rem` }}
    >
      <div className="w-4" />
      <File className="text-muted-foreground h-4 w-4 shrink-0" />
      <span className="text-muted-foreground flex-1 truncate text-sm">
        {doc.name}
      </span>
      {doc.locationCount != null && doc.locationCount > 1 ? (
        <span
          className="text-muted-foreground/70 shrink-0 text-xs"
          title={t`Also in other folders`}
          aria-label={t`In ${locations} folders`}
        >
          ×{doc.locationCount}
        </span>
      ) : null}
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
            doc.permissions.view
              ? "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
          )}
          tooltip={doc.permissions.view ? t`View enabled` : t`View disabled`}
        >
          {doc.permissions.view ? (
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
            doc.permissions.download
              ? "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
          )}
          tooltip={
            doc.permissions.download
              ? t`Download enabled`
              : t`Download disabled`
          }
        >
          {doc.permissions.download ? (
            <Download className="h-4 w-4" />
          ) : (
            <Download className="h-4 w-4 opacity-50" />
          )}
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}
