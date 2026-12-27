"use client";

import { ScrollText } from "@hvelv/ui/components/scrollText";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import type { RoomTreeDocument } from "@/features/datarooms/components/RoomTree/types";
import { DocumentTypeIcon } from "@/features/documents";

type Props = {
  doc: RoomTreeDocument;
  depth: number;
  isCollapsed: boolean;
  isMobile: boolean;
};

export function DocumentRow({ doc, depth, isCollapsed, isMobile }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          className={cn(
            "group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 transition-colors",
            "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            isCollapsed && "size-8 justify-center p-2",
          )}
          style={
            !isCollapsed
              ? {
                  paddingLeft: `${(depth + 1) * 1.5 + 0.5}rem`,
                }
              : {}
          }
        >
          <DocumentTypeIcon
            value={doc.contentType ?? doc.type}
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              "text-sidebar-foreground",
              "group-hover:text-sidebar-accent-foreground",
            )}
            size={16}
          />
          {!isCollapsed && (
            <span
              className={cn(
                "min-w-0 flex-1 text-sm transition-colors",
                "text-sidebar-foreground",
                "group-hover:text-sidebar-accent-foreground",
              )}
            >
              <ScrollText>{doc.name}</ScrollText>
            </span>
          )}
        </div>
      </TooltipTrigger>
      {isCollapsed && !isMobile && (
        <TooltipContent side="right" align="center">
          {doc.name}
        </TooltipContent>
      )}
    </Tooltip>
  );
}
