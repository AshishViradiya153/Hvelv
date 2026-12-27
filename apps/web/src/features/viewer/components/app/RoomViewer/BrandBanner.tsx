"use client";

import * as React from "react";

import {
  BannerDotsFallback,
  DATAROOM_COVER_FRAME_CLASS,
} from "@hvelv/ui/components/bannerDotsFallback";
import { cn } from "@hvelv/ui/lib/utils";

import { resolveBannerDisplayUrl } from "@/features/viewer/shared/branding/bannerPresets.ts";

import { useViewerBrandKit } from "../branding";

interface RoomBrandBannerProps {
  className?: string | undefined;
}

export function BrandBanner({ className }: RoomBrandBannerProps) {
  const kit = useViewerBrandKit();
  const [imgFailed, setImgFailed] = React.useState(false);

  const bannerUrl = resolveBannerDisplayUrl(kit?.banner);

  const [prevBannerUrl, setPrevBannerUrl] = React.useState(bannerUrl);
  if (prevBannerUrl !== bannerUrl) {
    setPrevBannerUrl(bannerUrl);
    setImgFailed(false);
  }

  if (kit && !kit.showBanner) return null;

  const showImg = Boolean(bannerUrl) && !imgFailed;

  return (
    <div
      aria-hidden="true"
      onDragStart={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        "border-border bg-background relative w-full shrink-0 cursor-default overflow-hidden border-b",
        "pointer-events-none select-none",
        DATAROOM_COVER_FRAME_CLASS,
        className,
      )}
      style={{ isolation: "isolate" }}
    >
      {showImg && bannerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- tenant-hosted banner URL, not a static asset
        <img
          src={bannerUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          fetchPriority="high"
          onError={() => setImgFailed(true)}
          onDragStart={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none"
          style={
            {
              WebkitUserDrag: "none",
              userSelect: "none",
              WebkitUserSelect: "none",
            } as React.CSSProperties
          }
        />
      ) : (
        <BannerDotsFallback idPrefix="room-banner-dots" />
      )}
    </div>
  );
}
