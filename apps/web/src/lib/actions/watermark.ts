"use server";

import { z } from "zod";

import { and, db, eq } from "@hvelv/db";
import { watermarkConfig } from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  WATERMARK_APPLY_ON_VALUES,
  WATERMARK_FONT_FAMILIES,
  type WatermarkApplyOn,
  type WatermarkFontFamily,
  type WatermarkImageConfig,
} from "@/features/links/shared/utils/linkUtils";
import { publicErrorMessage } from "@/lib/api/errors";
import {
  watermarkConfigFieldsSchema,
  watermarkConfigSchema,
  type WatermarkValues,
} from "@/lib/utils/watermark/watermarkConfigSchemas";
import {
  deleteStoredWatermarkImage,
  uploadWatermarkImage,
} from "@/lib/utils/watermark/watermarkImageUpload";
import { firstZodMessage } from "@/lib/validation/zodUserErrors";

const updateWatermarkSchema = watermarkConfigFieldsSchema.partial().extend({
  id: z.string(),
});

type WatermarkUpdateOptions = z.infer<typeof updateWatermarkSchema>;

type Watermark = {
  id: string;
  name: string;
  text: string;
  isTiled: boolean;
  position: string;
  rotation: number;
  color: string;
  fontSize: number;
  opacity: number;
  fontFamily?: WatermarkFontFamily | undefined;
  applyOn?: WatermarkApplyOn | undefined;
  image?: WatermarkImageConfig | undefined;
  createdAt: Date;
  updatedAt: Date;
};

function normalizeFontFamily(value: unknown): WatermarkFontFamily {
  return WATERMARK_FONT_FAMILIES.includes(value as WatermarkFontFamily)
    ? (value as WatermarkFontFamily)
    : "helvetica";
}

function normalizeApplyOn(value: unknown): WatermarkApplyOn {
  return WATERMARK_APPLY_ON_VALUES.includes(value as WatermarkApplyOn)
    ? (value as WatermarkApplyOn)
    : "both";
}

function toWatermark(
  row: {
    id: string;
    name: string;
    watermarkConfig: unknown;
    createdAt: Date;
    updatedAt: Date;
  },
  defaults: {
    text: string;
    isTiled: boolean;
    position: string;
    rotation: number;
    color: string;
    fontSize: number;
    opacity: number;
    fontFamily?: WatermarkFontFamily | undefined;
    applyOn?: WatermarkApplyOn | undefined;
    image?: WatermarkImageConfig | undefined;
  },
): Watermark {
  const watermark =
    (row.watermarkConfig as typeof defaults | null | undefined) ?? defaults;
  return {
    id: row.id,
    name: row.name,
    text: watermark.text || "",
    isTiled: watermark.isTiled,
    position: watermark.position || "center",
    rotation: watermark.rotation,
    color: watermark.color || "#000000",
    fontSize: watermark.fontSize,
    opacity: watermark.opacity,
    fontFamily: normalizeFontFamily(watermark.fontFamily),
    applyOn: normalizeApplyOn(watermark.applyOn),
    image: watermark.image,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export const createWatermarkConfig = withActionAuthAndOrg<
  WatermarkValues & { organizationId: string },
  Watermark
>(
  async (
    context: OrgActionContext,
    params: WatermarkValues & { organizationId: string },
  ): Promise<ActionOutcome<Watermark>> => {
    let image: WatermarkImageConfig | undefined;
    try {
      const data = watermarkConfigSchema.parse(params);

      image = await uploadWatermarkImage(data.image, context.organization.id);

      const watermarkConfigJson = {
        text: data.text ?? "",
        isTiled: data.isTiled,
        position: data.position,
        rotation: data.rotation,
        color: data.color,
        fontSize: data.fontSize,
        opacity: data.opacity,
        ...(image !== undefined && { image }),
        ...(data.fontFamily !== undefined && { fontFamily: data.fontFamily }),
        ...(data.applyOn !== undefined && { applyOn: data.applyOn }),
      };

      const [created] = await db
        .insert(watermarkConfig)
        .values({
          name: data.name,
          watermarkConfig: watermarkConfigJson,
          organizationId: context.organization.id,
        })
        .returning({
          id: watermarkConfig.id,
          name: watermarkConfig.name,
          watermarkConfig: watermarkConfig.watermarkConfig,
          createdAt: watermarkConfig.createdAt,
          updatedAt: watermarkConfig.updatedAt,
        });

      if (!created) {
        if (image?.url) {
          await deleteStoredWatermarkImage(
            image,
            context.organization.id,
          ).catch(() => undefined);
        }
        return {
          success: false,
          error: "Failed to create watermark config",
        };
      }

      return {
        success: true,
        data: toWatermark(created, watermarkConfigJson),
      };
    } catch (error) {
      if (image?.url) {
        await deleteStoredWatermarkImage(image, context.organization.id).catch(
          () => undefined,
        );
      }
      if (error instanceof z.ZodError) {
        return {
          success: false,
          error: firstZodMessage(
            error,
            "Please check your watermark details and try again.",
          ),
        };
      }

      console.error("Failed to create watermark config:", error);
      return {
        success: false,
        error: "Failed to create watermark config",
      };
    }
  },
  { minRole: "admin" },
);

/** Org-scoped update - lookup requires `context.organization.id`. */
export const updateWatermarkConfig = withActionAuthAndOrg<
  WatermarkUpdateOptions & { organizationId: string },
  Watermark
>(
  async (
    context: OrgActionContext,
    params: WatermarkUpdateOptions & { organizationId: string },
  ): Promise<ActionOutcome<Watermark>> => {
    let submittedImage: WatermarkImageConfig | undefined;
    const uploadState = { landed: false };
    try {
      const data = updateWatermarkSchema.parse(params);
      const organizationId = context.organization.id;

      submittedImage = await uploadWatermarkImage(data.image, organizationId);

      const outcome = await db.transaction(async (tx) => {
        const [locked] = await tx
          .select({ watermarkConfig: watermarkConfig.watermarkConfig })
          .from(watermarkConfig)
          .where(
            and(
              eq(watermarkConfig.id, data.id),
              eq(watermarkConfig.organizationId, organizationId),
            ),
          )
          .for("update")
          .limit(1);
        if (!locked) return null;

        const rawWatermark: unknown = locked.watermarkConfig;
        const existingWatermark = (
          typeof rawWatermark === "object" && rawWatermark !== null
            ? rawWatermark
            : {}
        ) as {
          text?: string | undefined;
          image?: WatermarkImageConfig | undefined;
          isTiled?: boolean | undefined;
          position?: string | undefined;
          rotation?: number | undefined;
          color?: string | undefined;
          fontSize?: number | undefined;
          opacity?: number | undefined;
          fontFamily?: string | undefined;
          applyOn?: "both" | "view" | "download" | undefined;
        };

        const image = submittedImage ?? existingWatermark.image;

        const watermarkConfigJson = {
          text:
            data.text !== undefined ? data.text : existingWatermark.text || "",
          ...(image !== undefined && { image }),
          isTiled:
            data.isTiled !== undefined
              ? data.isTiled
              : (existingWatermark.isTiled ?? false),
          position:
            data.position !== undefined
              ? data.position
              : existingWatermark.position || "center",
          rotation:
            data.rotation !== undefined
              ? data.rotation
              : (existingWatermark.rotation ?? 45),
          color:
            data.color !== undefined
              ? data.color
              : existingWatermark.color || "#000000",
          fontSize:
            data.fontSize !== undefined
              ? data.fontSize
              : (existingWatermark.fontSize ?? 12),
          opacity:
            data.opacity !== undefined
              ? data.opacity
              : (existingWatermark.opacity ?? 0.5),
          fontFamily:
            data.fontFamily !== undefined
              ? data.fontFamily
              : normalizeFontFamily(existingWatermark.fontFamily),
          applyOn:
            data.applyOn !== undefined
              ? data.applyOn
              : normalizeApplyOn(existingWatermark.applyOn),
        };

        const [updated] = await tx
          .update(watermarkConfig)
          .set({
            ...(data.name !== undefined && { name: data.name }),
            watermarkConfig: watermarkConfigJson,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(watermarkConfig.id, data.id),
              eq(watermarkConfig.organizationId, organizationId),
            ),
          )
          .returning({
            id: watermarkConfig.id,
            name: watermarkConfig.name,
            watermarkConfig: watermarkConfig.watermarkConfig,
            createdAt: watermarkConfig.createdAt,
            updatedAt: watermarkConfig.updatedAt,
          });
        if (!updated) return null;
        uploadState.landed = true;
        return {
          updated,
          watermarkConfigJson,
          replacedImage:
            existingWatermark.image?.url &&
            image?.url !== existingWatermark.image.url
              ? existingWatermark.image
              : null,
        };
      });

      if (!outcome) {
        return {
          success: false,
          error: "Watermark config not found",
        };
      }

      // Delete the replaced image only after the row update landed — a failed
      // update must not strand links pointing at a deleted object.
      if (outcome.replacedImage) {
        await deleteStoredWatermarkImage(outcome.replacedImage, organizationId);
      }

      return {
        success: true,
        data: toWatermark(outcome.updated, outcome.watermarkConfigJson),
      };
    } catch (error) {
      if (!uploadState.landed && submittedImage?.url) {
        await deleteStoredWatermarkImage(
          submittedImage,
          context.organization.id,
        ).catch(() => undefined);
      }
      if (error instanceof z.ZodError) {
        return {
          success: false,
          error: firstZodMessage(
            error,
            "Please check your watermark details and try again.",
          ),
        };
      }

      console.error("Failed to update watermark config:", error);
      return {
        success: false,
        error: "Failed to update watermark config",
      };
    }
  },
  { minRole: "admin" },
);

/** Hard delete; org-scoped. Links keep inline watermark settings. */
export const deleteWatermarkConfig = withActionAuthAndOrg<
  { id: string; organizationId: string },
  { success: boolean }
>(
  async (
    context: OrgActionContext,
    params: { id: string; organizationId: string },
  ): Promise<ActionOutcome<{ success: boolean }>> => {
    try {
      const existing = await db.query.watermarkConfig.findFirst({
        where: { id: params.id, organizationId: context.organization.id },
      });

      if (!existing) {
        return {
          success: false,
          error: "Watermark config not found",
        };
      }

      await db
        .delete(watermarkConfig)
        .where(
          and(
            eq(watermarkConfig.id, params.id),
            eq(watermarkConfig.organizationId, context.organization.id),
          ),
        );

      // Image after the row: a failed delete must not strand a live config
      // pointing at a missing object.
      await deleteStoredWatermarkImage(
        (
          existing.watermarkConfig as {
            image?: { url?: string | undefined } | undefined;
          } | null
        )?.image,
        context.organization.id,
      );

      return {
        success: true,
        data: { success: true },
      };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(
          error,
          "Failed to delete watermark config",
          "watermark:delete",
        ),
      };
    }
  },
  { minRole: "admin" },
);
