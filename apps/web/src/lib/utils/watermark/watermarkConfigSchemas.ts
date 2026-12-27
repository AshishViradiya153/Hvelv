import * as z from "zod";

import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import {
  WATERMARK_APPLY_ON_VALUES,
  WATERMARK_FONT_FAMILIES,
} from "@hvelv/shared/lib/watermarkFonts";

export const watermarkImageSchema = z
  .object({
    dataUrl: z.string().optional(),
    url: z.string().optional(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    scale: z.number().min(0.02).max(1),
  })
  .refine((value) => Boolean(value.dataUrl || value.url), {
    error: "Watermark image is required",
    path: ["dataUrl"],
  });

export const watermarkConfigFieldsSchema = z.object({
  name: nameField(),
  text: z.string().max(2000).optional(),
  image: watermarkImageSchema.optional(),
  isTiled: z.boolean(),
  position: z.enum([
    "top-left",
    "top-center",
    "top-right",
    "center-left",
    "center",
    "center-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
  ]),
  rotation: z.number().int().min(0).max(360),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  fontSize: z.number().int().min(8).max(72),
  opacity: z.number().min(0).max(1),
  fontFamily: z.enum(WATERMARK_FONT_FAMILIES).optional(),
  applyOn: z.enum(WATERMARK_APPLY_ON_VALUES).optional(),
});

export const watermarkConfigSchema = watermarkConfigFieldsSchema.superRefine(
  (data, ctx) => {
    const hasText = Boolean(data.text?.trim());
    if (!hasText && !data.image) {
      ctx.addIssue({
        code: "custom",
        message: "Watermark text or an image is required",
        path: ["text"],
      });
    }
  },
);

export type WatermarkValues = z.infer<typeof watermarkConfigSchema>;

export const watermarkConfigFormDefaults: WatermarkValues = {
  name: "",
  text: "",
  image: undefined,
  isTiled: false,
  position: "center",
  rotation: 45,
  color: "#000000",
  fontSize: 12,
  opacity: 0.5,
};
