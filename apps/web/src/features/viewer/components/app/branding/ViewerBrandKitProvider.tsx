"use client";

import * as React from "react";

import { PUBLIC_LANDING_URL } from "@hvelv/shared/lib/brand";

import type { Icon } from "@/features/organization";
import type { ViewerColorSchemeHint } from "@/features/viewer/server/branding/viewerAppearanceBoot";
import {
  HVELV_VIEWER_LOGO_TEXT,
  normalizeViewerBrand,
  resolveViewerBrandIcon,
  type ViewerBrandKit,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";

import { ViewerAppearanceProvider } from "./ViewerAppearanceProvider";

export interface ViewerLogo {
  product: boolean;
  icon?: Icon | undefined;
  name?: string | undefined;
  href?: string | undefined;
  alt: string;
}

const BrandKitContext = React.createContext<ViewerBrandKit | null>(null);

export function ViewerBrandKitProvider({
  brandKit,
  colorSchemeHint = null,
  children,
}: {
  brandKit?: ViewerBrandKit | null | undefined;
  colorSchemeHint?: ViewerColorSchemeHint | null | undefined;
  children: React.ReactNode;
}) {
  const value = React.useMemo(() => brandKit ?? null, [brandKit]);
  return (
    <BrandKitContext.Provider value={value}>
      <ViewerAppearanceProvider
        brandKit={brandKit ?? null}
        colorSchemeHint={colorSchemeHint}
      >
        {children}
      </ViewerAppearanceProvider>
    </BrandKitContext.Provider>
  );
}

export function useViewerBrandKit(): ViewerBrandKit | null {
  return React.useContext(BrandKitContext);
}

export function useBrandedViewerLogo(): ViewerLogo {
  const kit = useViewerBrandKit();

  return React.useMemo<ViewerLogo>(() => {
    const brand = normalizeViewerBrand(kit);

    if (brand.isProductFallback) {
      return {
        product: true,
        href: PUBLIC_LANDING_URL,
        alt: HVELV_VIEWER_LOGO_TEXT,
      };
    }

    if (!brand.logo) {
      return {
        product: false,
        name: brand.name,
        href: brand.href,
        alt: brand.name ?? HVELV_VIEWER_LOGO_TEXT,
      };
    }

    const icon = resolveViewerBrandIcon(brand);
    return {
      product: false,
      icon,
      name: brand.name,
      href: brand.href,
      alt: brand.name ?? HVELV_VIEWER_LOGO_TEXT,
    };
  }, [kit]);
}
