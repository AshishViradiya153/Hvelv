"use client";

import { useLingui } from "@lingui/react/macro";

import { Download, Eye, EyeOff } from "@hvelv/ui/components/icons";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";
import { cn } from "@hvelv/ui/lib/utils";

import { togglesToPerms } from "@/features/sharing/shared/permissions/permToggles.ts";

export type PermissionFlags = {
  canView: boolean;
  canDownload: boolean;
};

type ViewDownloadToggles = {
  value: PermissionFlags;
  onChange: (next: PermissionFlags) => void;
  disabled?: boolean | undefined;
  downloadDisabled?: boolean | undefined;
};

export function PermViewDownloadToggles({
  value,
  onChange,
  disabled = false,
  downloadDisabled = false,
}: ViewDownloadToggles) {
  const { t } = useLingui();

  const activePermissions = [
    ...(value.canView ? ["view"] : []),
    ...(value.canDownload ? ["download"] : []),
  ];

  const handleValueChange = (next: string[]) => {
    const flags = togglesToPerms(next, value.canDownload);
    onChange(flags);
  };

  return (
    <ToggleGroup
      type="multiple"
      value={activePermissions}
      onValueChange={handleValueChange}
      disabled={disabled}
    >
      <ToggleGroupItem
        value="view"
        aria-label={t`Toggle view`}
        disabled={disabled}
        className={cn(
          "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
          value.canView
            ? "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
        )}
        tooltip={value.canView ? t`View enabled` : t`View disabled`}
      >
        {value.canView ? (
          <Eye className="h-4 w-4" />
        ) : (
          <EyeOff className="h-4 w-4" />
        )}
      </ToggleGroupItem>
      <div className="bg-border h-4 w-px" />
      <ToggleGroupItem
        value="download"
        aria-label={t`Toggle download`}
        disabled={disabled || downloadDisabled}
        className={cn(
          "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
          value.canDownload
            ? "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
        )}
        tooltip={
          downloadDisabled
            ? t`Download controlled by document setting`
            : value.canDownload
              ? t`Download enabled`
              : t`Download disabled`
        }
      >
        {value.canDownload ? (
          <Download className="h-4 w-4" />
        ) : (
          <Download className="h-4 w-4 opacity-50" />
        )}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
