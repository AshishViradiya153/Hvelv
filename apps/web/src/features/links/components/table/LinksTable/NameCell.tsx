"use client";

import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Info, Users } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { NAME_COLUMN_WIDTH } from "@hvelv/ui/lib/dataTable";
import { cn } from "@hvelv/ui/lib/utils";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import type { Link } from "@/features/links/hooks/useLinks";
import { TabLink } from "@/features/organization";

interface LinksTableNameCellProps {
  link: Link;
  organizationSlug: string;
  fileRequestMode: boolean;
  expandedRows: Set<string>;
  getViewCount: (link: Link) => number;
  onToggleExpand: (linkId: string) => void;
}

export function NameCell({
  link,
  organizationSlug,
  fileRequestMode,
  expandedRows,
  getViewCount,
  onToggleExpand,
}: LinksTableNameCellProps) {
  const { t } = useLingui();
  const isGroupLink = link.audienceType === "GROUP" || !!link.groupId;
  const expiresAt = link.expiresAt;
  const isExpired = expiresAt ? new Date(expiresAt) < new Date() : false;
  const isExpanded = expandedRows.has(link.id);
  const invitationCount = link._count.invitationCampaigns;
  const viewCount = getViewCount(link);
  const canExpand = fileRequestMode && (viewCount > 0 || invitationCount > 0);
  const title = link.name || t`Untitled Link`;
  const description = link.description?.trim() || null;

  return (
    <div className="flex min-w-0 items-center gap-2">
      {fileRequestMode && (
        <ExpandRowCell
          isExpanded={isExpanded}
          canExpand={canExpand}
          onToggle={(e) => {
            e.stopPropagation();
            onToggleExpand(link.id);
          }}
        />
      )}
      <TabLink
        organizationSlug={organizationSlug}
        target={{ kind: "link", linkId: link.id }}
        name={link.name}
        className={cn(
          NAME_COLUMN_WIDTH.cellClassName,
          "text-foreground font-medium underline-offset-3 hover:underline hover:decoration-dotted",
        )}
      >
        <ScrollText>{title}</ScrollText>
      </TabLink>
      {description && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex shrink-0 cursor-help">
              <Info className="text-muted-foreground size-3.5" />
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <p className="max-w-xs whitespace-pre-wrap">{description}</p>
          </TooltipContent>
        </Tooltip>
      )}
      {isExpired && (
        <Badge variant="destructive" size="small">
          {t`Expired`}
        </Badge>
      )}
      {isGroupLink && link.group && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="outline"
              className="bg-primary/10 text-primary border-primary/20 flex items-center gap-1 px-1.5 py-0.5 text-xs"
            >
              <Users className="h-3 w-3" />
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            <p>{link.group.name}</p>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
