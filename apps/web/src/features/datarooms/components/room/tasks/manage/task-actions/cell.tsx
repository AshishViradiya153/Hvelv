"use client";

import { cn } from "@hvelv/ui/lib/utils";

import { isBoardItemDisabled } from "@/features/datarooms/lib";
import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import type { BoardItemStatus } from "@/features/datarooms/schemas/board";

import { ActionPrimary } from "./primary";

export function ActionTableCell({
  action,
  taskStatus,
  organizationSlug,
  dataRoomId,
  organizationId,
  readOnly = false,
}: {
  action: BoardItemAction | null;
  taskStatus: BoardItemStatus;
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
  readOnly?: boolean | undefined;
}) {
  if (!action) {
    return (
      <div className="text-muted-foreground flex justify-center text-sm">-</div>
    );
  }

  return (
    <div
      role="presentation"
      onClick={(event) => event.stopPropagation()}
      className="flex justify-center"
    >
      <ActionPrimary
        action={action}
        organizationSlug={organizationSlug}
        dataRoomId={dataRoomId}
        organizationId={organizationId}
        disabled={readOnly || isBoardItemDisabled(taskStatus)}
        className={cn("h-7 max-w-44 shrink truncate text-xs has-[>svg]:px-2")}
      />
    </div>
  );
}
