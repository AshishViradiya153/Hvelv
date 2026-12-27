"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Download, Folder, ListTodo, Upload } from "@hvelv/ui/components/icons";
import { NavMenu, NavMenuItem } from "@hvelv/ui/components/navMenu";
import { cn } from "@hvelv/ui/lib/utils";

const ROOT_NAV_GUTTER = "px-6 sm:px-24 lg:px-24";
const ROOT_NAV_ICON_CLASS = "size-3.5 shrink-0";

function RootNavItem({
  active,
  onClick,
  children,
  badge,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  badge?: number | undefined;
  icon: ReactNode;
}) {
  return (
    <NavMenuItem active={active}>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex items-center gap-2",
          active && "text-foreground",
        )}
      >
        {icon}
        {children}
        {badge != null && badge > 0 ? (
          <Badge variant="default">{badge}</Badge>
        ) : null}
      </button>
    </NavMenuItem>
  );
}

type ViewerRootNavProps = {
  downloadsActive: boolean;
  downloadsActiveCount?: number | undefined;
  onContentClick: () => void;
  onDownloadsClick: () => void;
  contentLabel: ReactNode;
  downloadsLabel: ReactNode;
  ariaLabel: string;
  actions?: ReactNode | undefined;
  className?: string | undefined;
  showDownloads?: boolean | undefined;
  showUploads?: boolean | undefined;
  uploadsActive?: boolean | undefined;
  onUploadsClick?: (() => void) | undefined;
  uploadsLabel?: ReactNode | undefined;
  showTasks?: boolean | undefined;
  tasksActive?: boolean | undefined;
  onTasksClick?: (() => void) | undefined;
  tasksLabel?: ReactNode | undefined;
};

function ViewerRootNav({
  downloadsActive,
  downloadsActiveCount = 0,
  onContentClick,
  onDownloadsClick,
  contentLabel,
  downloadsLabel,
  ariaLabel,
  actions,
  className,
  showDownloads = false,
  showUploads = false,
  uploadsActive = false,
  onUploadsClick,
  uploadsLabel,
  showTasks = false,
  tasksActive = false,
  onTasksClick,
  tasksLabel,
}: ViewerRootNavProps) {
  return (
    <NavMenu
      aria-label={ariaLabel}
      className={cn(
        ROOT_NAV_GUTTER,
        "flex h-8 flex-col justify-center",
        className,
      )}
    >
      <RootNavItem
        active={!downloadsActive && !uploadsActive && !tasksActive}
        onClick={onContentClick}
        icon={<Folder className={ROOT_NAV_ICON_CLASS} aria-hidden />}
      >
        {contentLabel}
      </RootNavItem>
      {showUploads && onUploadsClick ? (
        <RootNavItem
          active={uploadsActive}
          onClick={onUploadsClick}
          icon={<Upload className={ROOT_NAV_ICON_CLASS} aria-hidden />}
        >
          {uploadsLabel}
        </RootNavItem>
      ) : null}
      {showTasks && onTasksClick ? (
        <RootNavItem
          active={tasksActive}
          onClick={onTasksClick}
          icon={<ListTodo className={ROOT_NAV_ICON_CLASS} aria-hidden />}
        >
          {tasksLabel}
        </RootNavItem>
      ) : null}
      {showDownloads ? (
        <RootNavItem
          active={downloadsActive}
          onClick={onDownloadsClick}
          badge={downloadsActiveCount}
          icon={<Download className={ROOT_NAV_ICON_CLASS} aria-hidden />}
        >
          {downloadsLabel}
        </RootNavItem>
      ) : null}
      {actions ? (
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      ) : null}
    </NavMenu>
  );
}

export type ViewerTabsNavProps = {
  downloadsActive: boolean;
  downloadsActiveCount?: number | undefined;
  onContentClick: () => void;
  onDownloadsClick: () => void;
  showDownloads?: boolean | undefined;
  showUploads?: boolean | undefined;
  uploadsActive?: boolean | undefined;
  onUploadsClick?: (() => void) | undefined;
  showTasks?: boolean | undefined;
  tasksActive?: boolean | undefined;
  onTasksClick?: (() => void) | undefined;
  actions?: ReactNode | undefined;
  className?: string | undefined;
};

export function ViewerTabsNav({
  downloadsActive,
  downloadsActiveCount = 0,
  onContentClick,
  onDownloadsClick,
  showDownloads = false,
  showUploads = false,
  uploadsActive = false,
  onUploadsClick,
  showTasks = false,
  tasksActive = false,
  onTasksClick,
  actions,
  className,
}: ViewerTabsNavProps) {
  const { t } = useLingui();
  return (
    <ViewerRootNav
      downloadsActive={downloadsActive}
      downloadsActiveCount={downloadsActiveCount}
      onContentClick={onContentClick}
      onDownloadsClick={onDownloadsClick}
      contentLabel={t`Content`}
      downloadsLabel={t`Downloads`}
      ariaLabel={t`Dataroom sections`}
      showDownloads={showDownloads}
      showUploads={showUploads}
      uploadsActive={uploadsActive}
      onUploadsClick={onUploadsClick}
      uploadsLabel={t`Uploads`}
      showTasks={showTasks}
      tasksActive={tasksActive}
      onTasksClick={onTasksClick}
      tasksLabel={t`Tasks`}
      actions={actions}
      className={className}
    />
  );
}
