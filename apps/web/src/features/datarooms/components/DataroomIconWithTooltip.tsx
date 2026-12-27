"use client";

import { Hitbox } from "@hvelv/ui/components/hitbox";
import { Database } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";

interface DataroomRef {
  id: string;
  name: string;
}

interface RoomIconProps {
  organizationSlug: string;
  datarooms: DataroomRef[];
}

export function DataroomIconWithTooltip({
  organizationSlug,
  datarooms,
}: RoomIconProps) {
  if (datarooms.length === 0) {
    return <span className="text-muted-foreground text-sm">-</span>;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Hitbox
          size="lg"
          position="all"
          className="flex cursor-pointer items-center justify-center"
        >
          <Database className="text-muted-foreground h-4 w-4" />
        </Hitbox>
      </TooltipTrigger>
      <TooltipContent
        className="w-auto p-0"
        side="top"
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <div className="flex flex-col gap-0.5 p-2">
          {datarooms.map((dataroom, index) => (
            <Link
              key={dataroom.id}
              href={roomUrlBySlug(organizationSlug, dataroom.id)}
              className="group flex items-center gap-1.5 text-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-medium">{index + 1}.</span>
              <span className="underline-offset-3 group-hover:underline group-hover:decoration-dotted">
                {dataroom.name}
              </span>
            </Link>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
