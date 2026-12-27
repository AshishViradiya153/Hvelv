import "server-only";

import { z } from "zod";

import { dataEnvelope } from "./schemasA";

export const deadLetterSchema = z.object({
  outboxId: z.string(),
  eventName: z.string(),
  attempts: z.number().int(),
  createdAt: z.string(),
});

// Secondary resources: v1 re-envelopes bare bodies as `{ data: body }`,
// preserving pagination siblings.

export { offsetPageQueryFields } from "@hvelv/shared/api/pagination";

export const brandKitListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  logo: z.string().nullable(),
  banner: z.string().nullable(),
  dataroomContentLayout: z.string(),
  appearanceMode: z.string(),
  showBanner: z.boolean(),
  showFolderTree: z.boolean(),
  showLastUpdatedDate: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const brandKitDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  logo: z.string().nullable(),
  logoClickUrl: z.string().nullable(),
  banner: z.string().nullable(),
  authTitle: z.string().nullable(),
  dataroomContentLayout: z.enum(["TABLE", "GALLERY"]),
  appearanceMode: z.enum(["LIGHT", "DARK", "SYSTEM"]),
  showBanner: z.boolean(),
  showFolderTree: z.boolean(),
  showLastUpdatedDate: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const brandKitsListResponseSchema = dataEnvelope(
  z.object({
    brandKits: z.array(brandKitListItemSchema),
    total: z.number().int(),
  }),
);
