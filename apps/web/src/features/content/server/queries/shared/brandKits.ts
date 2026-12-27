import "server-only";

import { and, asc, db, eq } from "@hvelv/db";
import { BrandKit as BrandKitTable } from "@hvelv/db/schema";

export interface BrandKit {
  id: string;
  name: string;
  isDefault: boolean;
  logo: string | null;
  banner: string | null;
  dataroomContentLayout: string;
  appearanceMode: string;
  showBanner: boolean;
  showFolderTree: boolean;
  showLastUpdatedDate: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const listColumns = {
  id: true,
  name: true,
  isDefault: true,
  logo: true,
  banner: true,
  dataroomContentLayout: true,
  appearanceMode: true,
  showBanner: true,
  showFolderTree: true,
  showLastUpdatedDate: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** If kits exist but none is default, promote the oldest (heals bad create paths). */
async function ensureOrgDefaultBrandKit(organizationId: string): Promise<void> {
  const anyDefault = await db.query.BrandKit.findFirst({
    columns: { id: true },
    where: { organizationId, isDefault: true },
  });
  if (anyDefault) return;

  const [oldest] = await db
    .select({ id: BrandKitTable.id })
    .from(BrandKitTable)
    .where(eq(BrandKitTable.organizationId, organizationId))
    .orderBy(asc(BrandKitTable.createdAt), asc(BrandKitTable.id))
    .limit(1);
  if (!oldest) return;

  await db
    .update(BrandKitTable)
    .set({ isDefault: true, updatedAt: new Date() })
    .where(
      and(
        eq(BrandKitTable.id, oldest.id),
        eq(BrandKitTable.organizationId, organizationId),
      ),
    );
}

export async function getAllBrandKits(
  organizationId: string,
): Promise<BrandKit[]> {
  await ensureOrgDefaultBrandKit(organizationId);

  return db.query.BrandKit.findMany({
    columns: listColumns,
    where: { organizationId },
    orderBy: { isDefault: "desc", updatedAt: "desc", id: "desc" },
    limit: 500,
  });
}
