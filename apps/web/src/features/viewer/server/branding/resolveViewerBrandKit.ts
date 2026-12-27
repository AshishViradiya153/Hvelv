import "server-only";

import { db } from "@hvelv/db";

import {
  normalizeAppearanceMode,
  normalizeRoomContentLayout,
  type ViewerBrandKit,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";

const KIT_COLUMNS = {
  id: true,
  name: true,
  logo: true,
  logoClickUrl: true,
  banner: true,
  authTitle: true,
  dataroomContentLayout: true,
  appearanceMode: true,
  showBanner: true,
  showFolderTree: true,
  showLastUpdatedDate: true,
} as const;

function toViewerBrandKit(row: {
  id: string;
  name: string;
  logo: string | null;
  logoClickUrl: string | null;
  banner: string | null;
  authTitle: string | null;
  dataroomContentLayout: string;
  appearanceMode: string;
  showBanner: boolean;
  showFolderTree: boolean;
  showLastUpdatedDate: boolean;
}): ViewerBrandKit {
  const dataroomContentLayout = normalizeRoomContentLayout(
    row.dataroomContentLayout,
  );

  return {
    id: row.id,
    name: row.name,
    logo: row.logo,
    logoClickUrl: row.logoClickUrl,
    banner: row.banner,
    authTitle: row.authTitle,
    dataroomContentLayout,
    appearanceMode: normalizeAppearanceMode(row.appearanceMode),
    showBanner: row.showBanner,
    showFolderTree: row.showFolderTree,
    showLastUpdatedDate: row.showLastUpdatedDate,
  };
}

/** Resolution order: assigned kit (org-scoped) → org default kit → null */
export async function resolveViewerBrandKit(opts: {
  organizationId: string | null | undefined;
  brandKitId?: string | null | undefined;
}): Promise<ViewerBrandKit | null> {
  const organizationId = opts.organizationId?.trim();
  if (!organizationId) return null;

  const brandKitId = opts.brandKitId?.trim() || null;

  if (brandKitId) {
    const assigned = await db.query.BrandKit.findFirst({
      columns: KIT_COLUMNS,
      where: { id: brandKitId, organizationId },
    });
    if (assigned) return toViewerBrandKit(assigned);
  }

  const defaultKit = await db.query.BrandKit.findFirst({
    columns: KIT_COLUMNS,
    where: { organizationId, isDefault: true },
  });
  if (defaultKit) return toViewerBrandKit(defaultKit);

  return null;
}
