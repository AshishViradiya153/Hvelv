import "server-only";

import { db } from "@hvelv/db";

import {
  normalizeAppearanceMode,
  type ViewerAppearanceMode,
} from "@/features/viewer";

interface BrandKitOptions {
  brandKitId: string;
  organizationId: string;
}

type DataroomContentLayout = "TABLE" | "GALLERY";

export interface BrandKitDetails {
  id: string;
  name: string;
  isDefault: boolean;
  logo: string | null;
  logoClickUrl: string | null;
  banner: string | null;
  authTitle: string | null;
  dataroomContentLayout: DataroomContentLayout;
  appearanceMode: ViewerAppearanceMode;
  showBanner: boolean;
  showFolderTree: boolean;
  showLastUpdatedDate: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export async function getBrandKit(
  params: BrandKitOptions,
): Promise<BrandKitDetails | null> {
  const row = await db.query.BrandKit.findFirst({
    columns: {
      id: true,
      name: true,
      isDefault: true,
      logo: true,
      logoClickUrl: true,
      banner: true,
      authTitle: true,
      dataroomContentLayout: true,
      appearanceMode: true,
      showBanner: true,
      showFolderTree: true,
      showLastUpdatedDate: true,
      createdAt: true,
      updatedAt: true,
    },
    where: {
      id: params.brandKitId,
      organizationId: params.organizationId,
    },
  });

  if (!row) return null;

  return {
    ...row,
    dataroomContentLayout:
      row.dataroomContentLayout === "TABLE"
        ? ("TABLE" as const)
        : ("GALLERY" as const),
    appearanceMode: normalizeAppearanceMode(row.appearanceMode),
  };
}
