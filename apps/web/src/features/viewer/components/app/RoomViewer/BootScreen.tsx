"use client";

import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { ViewerChromeHost } from "@/features/viewer/components/app/chrome/nav/viewerChrome";
import {
  VIEWER_DATAROOM_LAYOUT,
  type ViewerDataroomContentLayout,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";

import { useViewerBrandKit } from "../branding";
import { BrandBanner } from "./BrandBanner";
import { BrandHeader } from "./BrandHeader";
import { ContentSkeleton } from "./ContentSkeleton";

export function RoomViewerBootBody({
  contentLayout: contentLayoutProp,
  className,
}: {
  contentLayout?: ViewerDataroomContentLayout | undefined;
  className?: string | undefined;
}) {
  const brandKit = useViewerBrandKit();
  const contentLayout =
    contentLayoutProp ??
    brandKit?.dataroomContentLayout ??
    VIEWER_DATAROOM_LAYOUT;
  const { t } = useLingui();

  return (
    <div
      className={cn("flex min-h-0 flex-1 overflow-hidden", className)}
      aria-busy="true"
      aria-label={t`Loading dataroom`}
    >
      <div className="bg-background text-foreground min-h-0 min-w-0 flex-1 overflow-hidden rounded-t-xl shadow-sm [content-visibility:auto]">
        <ContentSkeleton layout={contentLayout} />
      </div>
    </div>
  );
}

export function BootScreen({
  className,
  contentLayout,
}: {
  className?: string | undefined;
  contentLayout?: ViewerDataroomContentLayout | undefined;
} = {}) {
  return (
    <ViewerChromeHost
      className={cn("min-h-svh overflow-x-clip", className)}
      renderHeader={() => (
        <>
          <BrandHeader />
          <BrandBanner />
        </>
      )}
    >
      <RoomViewerBootBody contentLayout={contentLayout} />
    </ViewerChromeHost>
  );
}
