"use client";

import { cn } from "@hvelv/ui/lib/utils";

import { ViewerBrandKitProvider } from "@/features/viewer/components/app/branding";
import type { ViewerKind } from "@/features/viewer/components/app/chrome/nav/viewerKind";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { BootScreen } from "@/features/viewer/components/app/RoomViewer/BootScreen";
import type { ViewerColorSchemeHint } from "@/features/viewer/server/branding/viewerAppearanceBoot";
import type { ViewerBrandKit } from "@/features/viewer/shared/branding/viewerBrandKit.ts";

import { ViewerSkeleton } from "./ViewerSkeleton";

export interface ViewerRouteFallbackProps {
  linkId: string;
  variant: "document" | "dataroom" | "collect";
  kind?: ViewerKind | null | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  brandKit?: ViewerBrandKit | null | undefined;
  colorSchemeHint?: ViewerColorSchemeHint | null | undefined;
}

export function ViewerRouteFallback({
  linkId,
  variant,
  kind = null,
  domain,
  domainKey,
  brandKit = null,
  colorSchemeHint = null,
}: ViewerRouteFallbackProps) {
  if (variant === "dataroom") {
    return (
      <ViewerBrandKitProvider
        brandKit={brandKit}
        colorSchemeHint={colorSchemeHint}
      >
        <BootScreen />
      </ViewerBrandKitProvider>
    );
  }

  return (
    <ViewerBrandKitProvider
      brandKit={brandKit}
      colorSchemeHint={colorSchemeHint}
    >
      <ViewerRouteFallbackBody
        linkId={linkId}
        variant={variant}
        kind={kind}
        domain={domain}
        domainKey={domainKey}
      />
    </ViewerBrandKitProvider>
  );
}

function ViewerRouteFallbackBody({
  linkId,
  variant,
  kind = null,
  domain,
  domainKey,
}: {
  linkId: string;
  variant: "document" | "dataroom" | "collect";
  kind?: ViewerKind | null | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
}) {
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
  });

  return (
    <div
      className={cn("flex h-svh min-h-0 flex-col", "bg-background")}
      aria-busy="true"
    >
      <ViewerHeader host navbar={navbar} />
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {variant === "collect" ? null : <ViewerSkeleton kind={kind} />}
      </div>
    </div>
  );
}
