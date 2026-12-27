import "server-only";

import { db, eq, inArray, type DbOrTx } from "@hvelv/db";
import { LinkPresetTag } from "@hvelv/db/schema";
import { accessListConflicts } from "@hvelv/shared/lib/accessList";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { PlanFeature } from "@/features/billing";
import type { LinkWriteFields } from "@/features/links/shared/linkWriteFields";
import type { CustomFieldInput } from "@/features/links/shared/utils/linkUtils";
import {
  buildMetaTagFields,
  buildWatermarkConfig,
  formatAccessListConflict,
  processEmailProtection,
  watermarkConfigField,
  watermarkConfigForDb,
  type WatermarkConfig,
  type WatermarkImageConfig,
} from "@/features/links/shared/utils/linkUtils.ts";
import { assertTagsInOrgTx } from "@/features/tags/server";
import { andAll } from "@/lib/db/sqlPredicates";

export function resolveEmailProtection(input: LinkPresetWriteInput) {
  return processEmailProtection(
    input.emailProtected,
    input.emailAuthenticated,
    // Omitted means off, matching the update coupler (no surprise mail).
    input.enableNotification ?? false,
    input.allowList,
    input.enableAllowList,
    input.denyList,
    input.enableDenyList,
  );
}

/** Null strips after clamp: preset columns must be cleared, not skipped. */
export function presetPlanStrips(
  planLocked: (feature: PlanFeature) => boolean,
) {
  return {
    ...(planLocked("linkNotify")
      ? {
          expiresAt: null,
          ...buildMetaTagFields(
            false,
            undefined,
            undefined,
            undefined,
            undefined,
            true,
          ),
        }
      : {}),
    ...(planLocked("linkSecure")
      ? {
          allowList: [] as string[],
          denyList: [] as string[],
          watermarkConfigId: null,
          watermarkConfigJson: null,
        }
      : {}),
  };
}

export function buildWatermarkValues(input: LinkPresetWriteInput): {
  watermarkConfigId: string | null;
  watermarkConfigJson: WatermarkConfig | undefined;
} {
  const normalizedWatermarkConfigId =
    input.watermarkConfigId && typeof input.watermarkConfigId === "string"
      ? input.watermarkConfigId.trim() || undefined
      : undefined;

  const finalWatermarkConfigId = watermarkConfigField(
    input.enableWatermark,
    normalizedWatermarkConfigId,
    true,
  );

  const watermarkConfigJson = finalWatermarkConfigId
    ? undefined
    : watermarkConfigForDb(
        buildWatermarkConfig({
          enableWatermark: input.enableWatermark,
          watermarkText: input.watermarkText,
          watermarkIsTiled: input.watermarkIsTiled,
          watermarkPosition: input.watermarkPosition,
          watermarkRotation: input.watermarkRotation,
          watermarkColor: input.watermarkColor,
          watermarkFontSize: input.watermarkFontSize,
          watermarkOpacity: input.watermarkOpacity,
          watermarkFontFamily: input.watermarkFontFamily,
          watermarkApplyOn: input.watermarkApplyOn,
          watermarkImage: input.watermarkImage,
        }),
      );

  return {
    watermarkConfigId: finalWatermarkConfigId ?? null,
    watermarkConfigJson,
  };
}

export function conflictError(
  input: LinkPresetWriteInput,
  translate: MsgTr,
): string | null {
  const { finalEnableAllowList, finalEnableDenyList } =
    resolveEmailProtection(input);
  const conflicts =
    finalEnableAllowList && finalEnableDenyList
      ? accessListConflicts(input.allowList, input.denyList)
      : [];

  return conflicts.length > 0
    ? formatAccessListConflict(conflicts, translate)
    : null;
}

function uniqueTagIds(tagIds: string[] | undefined): string[] {
  return Array.from(
    new Set((tagIds ?? []).map((id) => id.trim()).filter(Boolean)),
  );
}

export async function replacePresetTags(
  client: DbOrTx,
  organizationId: string,
  linkPresetId: string,
  tagIds: string[],
) {
  const unique = uniqueTagIds(tagIds);
  // Re-validate under lock inside the write tx: the pre-tx org check races
  // a concurrent tag delete, which would FK-fail the insert as a 500.
  if (unique.length > 0) {
    await assertTagsInOrgTx(
      client,
      organizationId,
      unique,
      "One or more tags no longer exist",
    );
  }
  await client
    .delete(LinkPresetTag)
    .where(eq(LinkPresetTag.linkPresetId, linkPresetId));
  if (unique.length > 0) {
    await client
      .insert(LinkPresetTag)
      .values(unique.map((tagId) => ({ linkPresetId, tagId })));
  }
}

export async function resolvePresetTagIds(
  organizationId: string,
  tagIds: string[] | undefined,
): Promise<{ ok: true; tagIds: string[] } | { ok: false; message: string }> {
  const unique = uniqueTagIds(tagIds);
  if (unique.length === 0) return { ok: true, tagIds: [] };
  const rows = await db.query.Tag.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(eq(t.organizationId, organizationId), inArray(t.id, unique)),
    },
  });
  if (rows.length !== unique.length) {
    return { ok: false, message: "One or more tags no longer exist" };
  }
  return { ok: true, tagIds: unique };
}

export type LinkPresetCrudOutcome<T> =
  | { ok: true; data: T; warning?: string | undefined }
  | { ok: false; error: LinkPresetCrudErrorCode; message: string };

export interface LinkPresetWriteInput extends Omit<
  LinkWriteFields,
  "watermarkImage"
> {
  name?: string | undefined;
  /** Stored watermark image (post-upload shape), not the input shape. */
  watermarkImage?: WatermarkImageConfig | undefined;
  viewerUploadEnabled?: boolean | undefined;
}
export type LinkPresetCrudErrorCode =
  "bad_request" | "not_found" | "conflict" | "forbidden" | "failed";

export type LinkPresetCustomFieldInput = CustomFieldInput;
