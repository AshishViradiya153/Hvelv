"use client";

import type { ViewerNavbarAction } from "@/features/viewer/components/app/chrome/nav/ViewNavbar";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { ViewerHeaderBadges } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeaderBadges";
import type { ViewerNavbarState } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";

interface PdfHeaderProps {
  navbar: ViewerNavbarState;
  actions: ViewerNavbarAction[];
  zoom: number;
  currentPageNumber: number;
  totalPages: number;
}

export function PdfHeader({
  navbar,
  actions,
  zoom,
  currentPageNumber,
  totalPages,
}: PdfHeaderProps) {
  return (
    <ViewerHeader
      navbar={navbar}
      actions={actions}
      badge={
        <ViewerHeaderBadges
          zoom={zoom}
          currentPage={currentPageNumber}
          totalPages={totalPages}
        />
      }
    />
  );
}
