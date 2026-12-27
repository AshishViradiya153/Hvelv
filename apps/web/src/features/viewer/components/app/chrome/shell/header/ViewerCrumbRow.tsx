"use client";

import * as React from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ChevronRight, PanelLeftOpen } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import type { DataroomPreview } from "@/features/datarooms/server";
import { VIEWER_CRUMB_ROW } from "@/features/viewer/components/app/chrome/nav/viewerLayout";

import {
  buildUploadBreadcrumbs,
  type ViewerCrumb,
} from "./buildUploadBreadcrumbs";

type Props = {
  breadcrumbs: ViewerCrumb[];
  navigateToFolder: (folderId: string | null) => void;
  bleed?: boolean | undefined;
  showOpenTree?: boolean | undefined;
  onOpenTree?: (() => void) | undefined;
  openTreeLabel?: string | undefined;
  className?: string | undefined;
};

export function ViewerCrumbRow({
  breadcrumbs,
  navigateToFolder,
  bleed = false,
  showOpenTree = false,
  onOpenTree,
  openTreeLabel,
  className,
}: Props) {
  const { t } = useLingui();
  if (breadcrumbs.length === 0 && !showOpenTree) return null;

  return (
    <nav
      aria-label={t`Folder`}
      className={cn(
        bleed
          ? VIEWER_CRUMB_ROW
          : "flex h-9 min-w-0 items-center gap-1.5 overflow-x-auto",
        className,
      )}
    >
      {showOpenTree && onOpenTree ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenTree}
            icon={<PanelLeftOpen className="size-3.5" />}
            aria-label={openTreeLabel}
            tooltip={openTreeLabel}
            className="size-5 shrink-0 [&_svg]:size-3.5"
          />
          <span aria-hidden className="bg-border h-4 w-px shrink-0" />
        </>
      ) : null}
      {breadcrumbs.map((crumb, index) => {
        const isCurrent = index === breadcrumbs.length - 1;
        return (
          <React.Fragment key={crumb.id || "home"}>
            {index > 0 && (
              <span className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden>
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            )}
            <button
              type="button"
              onClick={() => navigateToFolder(crumb.id)}
              aria-current={isCurrent ? "page" : undefined}
              className={cn(
                "shrink-0 text-sm transition-colors",
                isCurrent
                  ? "font-medium opacity-100"
                  : "opacity-70 hover:opacity-100",
              )}
            >
              {typeof crumb.name === "string" ? crumb.name : t(crumb.name)}
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export function useRoomBreadcrumbs(
  previewData: DataroomPreview | null,
  selectedFolderId: string | null,
): ViewerCrumb[] {
  return React.useMemo(() => {
    if (!previewData) return [{ id: null, name: msg`Home` }];
    return buildUploadBreadcrumbs(
      selectedFolderId ?? "root",
      previewData.folders,
    );
  }, [previewData, selectedFolderId]);
}
