import "server-only";

import { and, db, eq, type DbOrTx } from "@hvelv/db";
import { watermarkConfig } from "@hvelv/db/schema";

import { ApiError } from "@/lib/api/errors";

export async function assertWatermarkConfigInOrg(
  tx: DbOrTx,
  organizationId: string,
  watermarkConfigId: string | null | undefined,
): Promise<void> {
  if (!watermarkConfigId) return;

  const [owned] = await tx
    .select({ id: watermarkConfig.id })
    .from(watermarkConfig)
    .where(
      and(
        eq(watermarkConfig.id, watermarkConfigId),
        eq(watermarkConfig.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!owned) {
    throw new ApiError({
      code: "not_found",
      message: "Watermark config not found",
    });
  }
}

export async function assertWatermarkConfigWrite(
  tx: DbOrTx,
  organizationId: string,
  enableWatermark: boolean | null | undefined,
  watermarkConfigId: string | null | undefined,
): Promise<void> {
  if (!enableWatermark) return;
  await assertWatermarkConfigInOrg(tx, organizationId, watermarkConfigId);
}

export async function watermarkConfigError(
  organizationId: string,
  watermarkConfigId: string | null | undefined,
): Promise<string | null> {
  try {
    await assertWatermarkConfigInOrg(db, organizationId, watermarkConfigId);
    return null;
  } catch (error) {
    return error instanceof ApiError
      ? error.message
      : "Watermark config not found";
  }
}
