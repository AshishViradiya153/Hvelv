"use client";

import { useLingui } from "@lingui/react/macro";

import { Download, Eye, EyeOff, Link2 } from "@hvelv/ui/components/icons";
import { ToggleGroup, ToggleGroupItem } from "@hvelv/ui/components/toggleGroup";
import { cn } from "@hvelv/ui/lib/utils";

import type { NewFilePermLink } from "./index";
import type { LinkSelection } from "./useNewFileLinkPermsSheet";

export function LinkPermissionToggleList({
  docId,
  links,
  rowSelections,
  saving,
  setSelectionsForDocLink,
}: {
  docId: string;
  links: NewFilePermLink[];
  rowSelections: Record<string, LinkSelection>;
  saving: boolean;
  setSelectionsForDocLink: (
    docKey: string,
    linkId: string,
    toggles: string[],
  ) => void;
}) {
  const { t } = useLingui();
  return (
    <div className="space-y-2">
      {links.map((link) => {
        const sel = rowSelections[link.id];
        const activePermissions: string[] = [];
        if (sel) {
          if (sel.canView) activePermissions.push("view");
          if (sel.canDownload) activePermissions.push("download");
        }
        return (
          <div
            key={link.id}
            className="flex items-center justify-between gap-3 rounded-md border px-3 py-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Link2 className="text-muted-foreground h-5 w-5 shrink-0" />
              <span className="truncate text-sm font-medium">
                {link.name ?? t`Untitled link`}
              </span>
            </div>
            <ToggleGroup
              type="multiple"
              value={activePermissions}
              onValueChange={(value) => {
                setSelectionsForDocLink(docId, link.id, value);
              }}
              disabled={saving}
            >
              <ToggleGroupItem
                value="view"
                aria-label={t`Toggle view`}
                size="sm"
                className={cn(
                  "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
                  sel?.canView
                    ? "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                    : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
                )}
                tooltip={sel?.canView ? t`View enabled` : t`View disabled`}
              >
                {sel?.canView ? (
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
                disabled={saving}
                className={cn(
                  "text-muted-foreground hover:ring-muted-foreground/40 px-2 hover:ring-1",
                  sel?.canDownload
                    ? "bg-primary text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                    : "bg-muted text-muted-foreground data-[state=on]:bg-muted data-[state=on]:text-muted-foreground",
                )}
                tooltip={
                  sel?.canDownload ? t`Download enabled` : t`Download disabled`
                }
              >
                {sel?.canDownload ? (
                  <Download className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4 opacity-50" />
                )}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        );
      })}
    </div>
  );
}
