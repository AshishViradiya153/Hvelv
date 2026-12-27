"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@hvelv/ui/components/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { ViewerCell } from "@/features/analytics";
import type { TaskAssignee } from "@/features/datarooms/lib";
import { getViewerDisplayName, getViewerInitials } from "@/features/viewer";
import { getImageUrl } from "@/lib/storage/imageUrl";

const MAX_AVATARS = 3;

function assigneeViewerCellProps(assignee: TaskAssignee) {
  return {
    viewerName: assignee.name?.trim() || null,
    viewerEmail: assignee.email,
    image: assignee.image,
  };
}

function AssigneeTooltipContent({ assignee }: { assignee: TaskAssignee }) {
  const { t } = useLingui();
  const displayName = getViewerDisplayName(
    assignee.name,
    assignee.email,
    t`Unknown`,
  );

  return (
    <div className="space-y-0.5">
      <p className="text-sm font-medium">{displayName}</p>
      <p className="text-muted-foreground text-xs">{assignee.email}</p>
    </div>
  );
}

function AssigneeAvatar({
  assignee,
  className,
}: {
  assignee: TaskAssignee;
  className?: string | undefined;
}) {
  const { t } = useLingui();
  const displayName = getViewerDisplayName(
    assignee.name,
    assignee.email,
    t`Unknown`,
  );
  const imageUrl = assignee.image ? getImageUrl(assignee.image) : null;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Avatar className={cn("size-8", className)}>
          {imageUrl ? <AvatarImage src={imageUrl} alt={displayName} /> : null}
          <AvatarFallback className="text-xs">
            {getViewerInitials(assignee.name, assignee.email)}
          </AvatarFallback>
        </Avatar>
      </TooltipTrigger>
      <TooltipContent side="top" align="center">
        <AssigneeTooltipContent assignee={assignee} />
      </TooltipContent>
    </Tooltip>
  );
}

interface TaskAssigneesCellProps {
  assignees: TaskAssignee[];
  className?: string | undefined;
}

export function TaskAssigneesCell({
  assignees,
  className,
}: TaskAssigneesCellProps) {
  const { t } = useLingui();
  if (assignees.length === 0) {
    return (
      <div className={cn("flex w-full justify-center", className)}>
        <ViewerCell align="center" emptyLabel={t`Unassigned`} />
      </div>
    );
  }

  const [onlyAssignee] = assignees;
  if (assignees.length === 1 && onlyAssignee) {
    return (
      <div className={cn("flex w-full justify-center", className)}>
        <ViewerCell {...assigneeViewerCellProps(onlyAssignee)} align="center" />
      </div>
    );
  }

  const visibleAssignees = assignees.slice(0, MAX_AVATARS);
  const overflowAssignees = assignees.slice(MAX_AVATARS);
  const overflowCount = overflowAssignees.length;

  return (
    <div className={cn("flex w-full justify-center", className)}>
      <AvatarGroup>
        {visibleAssignees.map((assignee) => (
          <AssigneeAvatar key={assignee.userId} assignee={assignee} />
        ))}
        {overflowCount > 0 ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <AvatarGroupCount className="cursor-default">
                +{overflowCount}
              </AvatarGroupCount>
            </TooltipTrigger>
            <TooltipContent side="top" align="center" className="max-w-sm p-2">
              <ul className="space-y-2">
                {overflowAssignees.map((assignee) => (
                  <li key={assignee.userId}>
                    <AssigneeTooltipContent assignee={assignee} />
                  </li>
                ))}
              </ul>
            </TooltipContent>
          </Tooltip>
        ) : null}
      </AvatarGroup>
    </div>
  );
}
