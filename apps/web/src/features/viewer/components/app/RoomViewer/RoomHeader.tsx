"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Download, Upload } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";
import { cn } from "@hvelv/ui/lib/utils";

import { ViewerTabsNav } from "@/features/viewer/components/app/chrome/nav/RootTab";
import { useViewerRootTabs } from "@/features/viewer/components/app/chrome/nav/rootTabs";
import { VIEWER_STICKY_TABS } from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import type { ViewerNavbarAction } from "@/features/viewer/components/app/chrome/nav/ViewNavbar";
import type { ViewerCrumb } from "@/features/viewer/components/app/chrome/shell/header/buildUploadBreadcrumbs";
import { ViewerCrumbRow } from "@/features/viewer/components/app/chrome/shell/header/ViewerCrumbRow";
import type { ViewerQAState } from "@/features/viewer/shared/qa/viewerQAState";

const TAB_ROW_ACTION_ICON_OUTER = "size-7 shrink-0 p-0";
const TAB_ROW_ACTION_ICON_INNER = "p-0 [&_svg]:size-3.5";

interface RoomHeaderProps {
  breadcrumbs: ViewerCrumb[];
  navigateToFolder: (folderId: string | null) => void;
  bulkDownload: { available: boolean; onRun: () => void };
  /** Derived by the parent: loading → published → ask → none. */
  qa: { state: ViewerQAState; onShortcut: () => void };
  /** Folder tree toggle (content area only, brand-kit gated). */
  tree?:
    { enabled: boolean; open: boolean; onOpenTree: () => void } | undefined;
}

function TabRowActions({ actions }: { actions: ViewerNavbarAction[] }) {
  if (actions.length === 0) return null;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {actions.map((action) => {
        const key = action.id ?? action.label;
        const iconOnly = action.iconOnly === true;
        return (
          <Button
            key={key}
            variant={action.variant || "secondary"}
            size={iconOnly ? "icon" : "sm"}
            icon={action.icon}
            text={iconOnly ? undefined : action.label}
            aria-label={iconOnly ? action.label : undefined}
            disabled={action.disabled}
            onClick={action.onClick}
            tooltip={action.tooltip}
            shortcut={action.shortcut}
            className={cn(
              iconOnly ? TAB_ROW_ACTION_ICON_OUTER : "h-7",
              action.className,
            )}
            innerClassName={
              iconOnly
                ? TAB_ROW_ACTION_ICON_INNER
                : "gap-1 text-xs font-medium [&_svg]:size-3.5"
            }
          />
        );
      })}
    </div>
  );
}

export function RoomHeader({
  breadcrumbs,
  navigateToFolder,
  bulkDownload,
  qa,
  tree,
}: RoomHeaderProps) {
  const { t } = useLingui();
  const isMobile = useIsMobile();
  const tabs = useViewerRootTabs();
  const {
    downloadsActive,
    downloadsActiveCount,
    onContentClick,
    onDownloadsClick,
    showDownloads,
    showUploads,
    uploadsActive,
    onUploadsClick,
    showTasks,
    tasksActive,
    onTasksClick,
  } = tabs;
  const { available: canBulkDownload, onRun: onBulkDownload } = bulkDownload;
  // Upload navigates to the Uploads tab, which owns the upload dialog.
  useKeyboardShortcut(
    "u",
    () => {
      onUploadsClick?.();
    },
    {
      priority: 1,
      enabled: Boolean(showUploads && onUploadsClick),
    },
  );

  const brandActions = React.useMemo((): ViewerNavbarAction[] => {
    const downloadAction = (): ViewerNavbarAction => ({
      id: "bulk-download",
      label: t`Download`,
      icon: <Download />,
      onClick: onBulkDownload,
      variant: "secondary",
      tooltip: t`Download zip`,
    });

    if (downloadsActive) {
      return canBulkDownload ? [downloadAction()] : [];
    }

    const actions: ViewerNavbarAction[] = [];

    if (qa.state === "loading") {
      actions.push({
        id: "qa-loading",
        label: t`Q&A`,
        disabled: true,
      });
    } else if (qa.state === "published" || qa.state === "ask") {
      actions.push({
        id: "qa",
        label: qa.state === "published" ? t`View Q&A` : t`Ask a Question`,
        onClick: qa.onShortcut,
        variant: "outline",
        shortcut: (
          <KbdGroup>
            <Kbd>⌘K</Kbd>
          </KbdGroup>
        ),
      });
    }

    if (showUploads && onUploadsClick) {
      actions.push({
        id: "upload",
        label: t`Upload`,
        icon: <Upload />,
        onClick: onUploadsClick,
        variant: "default",
        iconOnly: isMobile,
        tooltip: isMobile ? t`Upload documents` : t`Upload documents (U)`,
        shortcut: !isMobile ? (
          <KbdGroup>
            <Kbd>U</Kbd>
          </KbdGroup>
        ) : undefined,
      });
    }

    // Index + bulk Download live in the content-column toolbar (beside the tree).

    return actions;
  }, [
    canBulkDownload,
    downloadsActive,
    isMobile,
    onBulkDownload,
    onUploadsClick,
    qa,
    showUploads,
    t,
  ]);

  const showOpenTree = Boolean(tree?.enabled && !tree.open && !downloadsActive);
  const breadcrumbRow =
    !downloadsActive && (breadcrumbs.length > 0 || showOpenTree) ? (
      <ViewerCrumbRow
        breadcrumbs={breadcrumbs}
        navigateToFolder={navigateToFolder}
        bleed
        showOpenTree={showOpenTree}
        onOpenTree={() => tree?.onOpenTree()}
        openTreeLabel={t`Open folder tree`}
      />
    ) : null;

  return (
    <>
      <div className={cn("bg-background shrink-0", VIEWER_STICKY_TABS)}>
        <ViewerTabsNav
          downloadsActive={downloadsActive}
          downloadsActiveCount={downloadsActiveCount}
          onContentClick={onContentClick}
          onDownloadsClick={onDownloadsClick}
          showDownloads={showDownloads}
          showUploads={showUploads}
          uploadsActive={uploadsActive}
          onUploadsClick={onUploadsClick}
          showTasks={showTasks}
          tasksActive={tasksActive}
          onTasksClick={onTasksClick}
          actions={<TabRowActions actions={brandActions} />}
        />
      </div>
      {breadcrumbRow}
    </>
  );
}
