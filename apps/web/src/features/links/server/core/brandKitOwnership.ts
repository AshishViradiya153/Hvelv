import "server-only";

import { db, type DbOrTx } from "@hvelv/db";

export async function resolveBrandKitIdInTx(
  tx: DbOrTx,
  organizationId: string,
  brandKitId: string | null | undefined,
): Promise<
  | { ok: true; id: string | null }
  | { ok: false; error: { code: "validation_failed"; message: string } }
> {
  const trimmed = brandKitId?.trim() || null;
  if (!trimmed) return { ok: true, id: null };
  const kit = await tx.query.BrandKit.findFirst({
    columns: { id: true },
    where: { id: trimmed, organizationId },
  });
  if (!kit) {
    return {
      ok: false,
      error: { code: "validation_failed", message: "Brand kit not found" },
    };
  }
  return { ok: true, id: kit.id };
}

export async function assertBrandKitInOrg(
  organizationId: string,
  brandKitId: string | null | undefined,
): Promise<{ ok: true; id: string | null } | { ok: false; message: string }> {
  const trimmed = brandKitId?.trim() || null;
  if (!trimmed) return { ok: true, id: null };
  const kit = await db.query.BrandKit.findFirst({
    columns: { id: true },
    where: { id: trimmed, organizationId },
  });
  if (!kit) return { ok: false, message: "Brand kit not found" };
  return { ok: true, id: kit.id };
}
