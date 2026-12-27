"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { VIEWER_STICKY_NAV } from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import { ViewNavbar } from "@/features/viewer/components/app/chrome/nav/ViewNavbar";
import { ReportHeaderButton } from "@/features/viewer/components/app/viewer/report/ReportButton";

import { useBrandedViewerLogo } from "../branding";

interface RoomBrandHeaderProps {
  actions?: React.ComponentProps<typeof ViewNavbar>["actions"] | undefined;
  className?: string | undefined;
}

export function BrandHeader({ actions, className }: RoomBrandHeaderProps) {
  const { t } = useLingui();
  const logo = useBrandedViewerLogo();
  const actionsWithReport = React.useMemo<
    NonNullable<React.ComponentProps<typeof ViewNavbar>["actions"]>
  >(() => {
    const base = actions ?? [];
    if (base.some((action) => action.id === "report")) return base;
    return [
      ...base,
      { id: "report", label: t`Report`, node: <ReportHeaderButton /> },
    ];
  }, [actions, t]);

  return (
    <div
      className={cn(
        "flex shrink-0 items-center border-b border-black/10 dark:border-white/10",
        VIEWER_STICKY_NAV,
        className,
      )}
    >
      <ViewNavbar
        logo={logo}
        actions={actionsWithReport}
        className={cn("h-12", "min-w-0 flex-1 border-0 bg-transparent")}
        containerClassName={cn("px-6 sm:px-24 lg:px-24", "h-12")}
      />
    </div>
  );
}
