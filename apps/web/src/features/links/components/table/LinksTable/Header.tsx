"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { Archive, ArchiveRestore, Link2 } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

interface LinksTableHeaderProps {
  title: string;
  count: number;
  isArchivedView: boolean;
  onToggleArchived: () => void;
  countSkeleton?: boolean | undefined;
  disabled?: boolean | undefined;
}

export function Header({
  title,
  count,
  isArchivedView,
  onToggleArchived,
  countSkeleton = false,
  disabled = false,
}: LinksTableHeaderProps) {
  const { t } = useLingui();
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <TableSectionHeader
        icon={Link2}
        title={title}
        count={count}
        countSkeleton={countSkeleton}
        className="mb-0"
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant={isArchivedView ? "secondary" : "ghost"}
            size="sm"
            disabled={disabled}
            onClick={onToggleArchived}
            className="gap-2"
            icon={
              isArchivedView ? (
                <ArchiveRestore className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              )
            }
            text={isArchivedView ? t`Show Active Links` : t`Archive Links`}
          />
        </TooltipTrigger>
        <TooltipContent>
          <p>
            {isArchivedView
              ? t`Switch to view active links`
              : t`View archived links`}
          </p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
