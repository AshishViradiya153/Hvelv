"use client";

import { type TrMsg } from "@hvelv/shared/lib/i18n/msgTr";

import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import { type Viewer } from "@/features/content/server";

import { viewerActions } from "../viewer-actions";

interface RowActionsCellProps {
  viewer: Viewer;
  isArchived: boolean;
  translateMessage: TrMsg;
  onAssignTags: (viewer: Viewer) => void;
  onArchive: (viewer: Viewer) => void;
}

export function RowActionsCell({
  viewer,
  isArchived,
  translateMessage,
  onAssignTags,
  onArchive,
}: RowActionsCellProps) {
  // Archive/tags are writes: hide the menu for view-only roles (server
  // enforces the same gate; this avoids dead-end 403s).

  return (
    <div className="flex items-center justify-end">
      <RowActionsMenu
        options={viewerActions({
          isArchived,
          translate: translateMessage,
        })}
        onAction={(action) => {
          if (!action) return;
          switch (action) {
            case "assign-tags":
              void onAssignTags(viewer);
              break;
            case "archive":
              onArchive(viewer);
              break;
            default:
              break;
          }
        }}
      />
    </div>
  );
}
