"use client";

import { Badge } from "@hvelv/ui/components/badge";

type ViewerHeaderBadgesProps = {
  zoom?: number | undefined;
  currentPage?: number | undefined;
  totalPages?: number | undefined;
  showPage?: boolean | undefined;
};

export function ViewerHeaderBadges({
  zoom,
  currentPage,
  totalPages,
  showPage = totalPages != null && totalPages > 1,
}: ViewerHeaderBadgesProps) {
  const showZoom = zoom != null && zoom !== 1;

  return (
    <div className="flex items-center gap-1.5">
      {showPage && currentPage != null && totalPages != null ? (
        <Badge variant="outline" size="small" className="h-8 px-2.5">
          {currentPage} / {totalPages}
        </Badge>
      ) : null}
      {showZoom ? (
        <Badge variant="outline" size="small" className="h-8 px-2.5">
          {Math.round(zoom * 100)}%
        </Badge>
      ) : null}
    </div>
  );
}
