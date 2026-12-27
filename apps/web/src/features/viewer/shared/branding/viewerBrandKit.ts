import type {
  BrandKitAppearanceMode,
  DataroomContentLayout,
} from "@hvelv/db/enums";

import { parseOrgIcon, type Icon } from "@/features/organization";

export type ViewerDataroomContentLayout = Extract<
  DataroomContentLayout,
  "TABLE" | "GALLERY"
>;

export type ViewerAppearanceMode = BrandKitAppearanceMode;

export type ResolvedAppearanceTheme = "light" | "dark";

export interface ViewerBrandKit {
  id: string;
  name: string;
  logo: string | null;
  logoClickUrl: string | null;
  banner: string | null;
  authTitle: string | null;
  dataroomContentLayout: ViewerDataroomContentLayout;
  appearanceMode: ViewerAppearanceMode;
  showBanner: boolean;
  showFolderTree: boolean;
  showLastUpdatedDate: boolean;
}

export const VIEWER_DATAROOM_LAYOUT: ViewerDataroomContentLayout = "GALLERY";

const VIEWER_APPEARANCE_MODE: ViewerAppearanceMode = "SYSTEM";

export function normalizeAppearanceMode(
  mode: string | null | undefined,
): ViewerAppearanceMode {
  if (mode === "LIGHT" || mode === "DARK" || mode === "SYSTEM") return mode;
  return VIEWER_APPEARANCE_MODE;
}

export function normalizeRoomContentLayout(
  layout: string | null | undefined,
): ViewerDataroomContentLayout {
  if (layout === "TABLE" || layout === "GALLERY") {
    return layout;
  }
  return VIEWER_DATAROOM_LAYOUT;
}

/** Resolve kit mode against the device preference (SYSTEM → light|dark). */
export function resolveAppearanceTheme(
  mode: string | null | undefined,
  systemIsDark: boolean,
): ResolvedAppearanceTheme {
  const normalized = normalizeAppearanceMode(mode);
  if (normalized === "DARK") return "dark";
  if (normalized === "LIGHT") return "light";
  return systemIsDark ? "dark" : "light";
}

export function pickDefaultBrandKitId(
  kits: readonly { id: string; isDefault: boolean }[],
): string {
  return kits.find((kit) => kit.isDefault)?.id ?? "";
}

export const HVELV_VIEWER_LOGO_TEXT = "Hvelv";

export interface NormalizedViewerBrand {
  logo: string;
  name: string | undefined;
  href: string | undefined;
  isProductFallback: boolean;
}

function sanitizeViewerBrandHref(
  raw: string | null | undefined,
  hasCustomBrand: boolean,
): string | undefined {
  if (!hasCustomBrand) return undefined;
  const href = raw?.trim() || "";
  if (!/^https?:\/\//i.test(href)) return undefined;
  return href;
}

export function normalizeViewerBrand(
  kit:
    Pick<ViewerBrandKit, "logo" | "name" | "logoClickUrl"> | null | undefined,
): NormalizedViewerBrand {
  const logo = kit?.logo?.trim() || "";
  const name = kit?.name.trim() || undefined;
  const hasCustomBrand = Boolean(logo) || Boolean(name);
  return {
    logo,
    name,
    href: sanitizeViewerBrandHref(kit?.logoClickUrl, hasCustomBrand),
    isProductFallback: !hasCustomBrand,
  };
}

export function resolveViewerBrandIcon(
  brand: NormalizedViewerBrand,
): Icon | undefined {
  if (!brand.logo) return undefined;
  return parseOrgIcon(brand.logo, brand.name ?? HVELV_VIEWER_LOGO_TEXT);
}
