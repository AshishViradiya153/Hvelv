"use client";

import { useLingui } from "@lingui/react/macro";

import { Download, Eye, EyeOff } from "@hvelv/ui/components/icons";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";
import { cn } from "@hvelv/ui/lib/utils";

import type { FileOrFolder } from "./types";

interface PermissionTogglesProps {
  permissions: FileOrFolder["permissions"];
  readOnly: boolean;
  onValueChange: (values: string[]) => void;
}

export function PermissionToggles({
  permissions,
  readOnly,
  onValueChange,
}: PermissionTogglesProps) {
  const { t } = useLingui();

  const activePermissions: string[] = [];
  for (const [key, value] of Object.entries(permissions)) {
    if (key === "partialView" || key === "partialDownload") continue;
    if (value === true) activePermissions.push(key);
  }

  return (
    <ToggleGroup
      type="multiple"
      value={activePermissions}
      onValueChange={onValueChange}
      className={cn(readOnly && "pointer-events-none opacity-60")}
    >
      <ToggleGroupItem
        value="view"
        aria-label={t`Toggle view`}
        className={cn(
          "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
          permissions.view || permissions.partialView
            ? permissions.partialView
              ? "bg-primary/50 text-primary-foreground data-[state=on]:bg-primary/50 data-[state=on]:text-primary-foreground"
              : "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
        )}
        tooltip={
          permissions.partialView
            ? t`Some children have view permission`
            : permissions.view
              ? t`View enabled`
              : t`View disabled`
        }
      >
        {permissions.view || permissions.partialView ? (
          <Eye className="h-4 w-4" />
        ) : (
          <EyeOff className="h-4 w-4" />
        )}
      </ToggleGroupItem>
      <div className="bg-border h-4 w-px" />
      <ToggleGroupItem
        value="download"
        aria-label={t`Toggle download`}
        className={cn(
          "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
          permissions.download || permissions.partialDownload
            ? permissions.partialDownload
              ? "bg-primary/50 text-primary-foreground data-[state=on]:bg-primary/50 data-[state=on]:text-primary-foreground"
              : "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
        )}
        tooltip={
          permissions.partialDownload
            ? t`Some children have download permission`
            : permissions.download
              ? t`Download enabled`
              : t`Download disabled`
        }
      >
        {permissions.download || permissions.partialDownload ? (
          <Download className="h-4 w-4" />
        ) : (
          <Download className="h-4 w-4 opacity-50" />
        )}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
