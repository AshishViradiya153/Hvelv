import { z } from "zod";

import { tinybird } from "@/lib/tinybird/client";
import { emptyString } from "@/lib/tinybird/emptyString";
import { viewerEventEnvShape } from "@/lib/tinybird/viewerEventSchema";

const pageViewSchema = z.object({
  id: z.string(),
  linkId: z.string(),
  documentId: emptyString,
  viewId: z.string(),
  viewerId: emptyString,
  dataroomId: emptyString,
  groupId: z.string().optional().default(""),
  organizationId: z.string().min(1),
  versionNumber: z
    .number()
    .int()
    .min(1)
    .max(2_147_483_647)
    .optional()
    .default(1),
  time: z.string(),
  duration: z.number().int(),
  // Digits (bounded, pipes cast for ordering) or the metadata sentinel.
  pageNumber: z.union([
    z.literal("no-time"),
    z
      .string()
      .regex(/^\d{1,7}$/)
      .refine((v) => Number(v) <= 1_000_000),
  ]),
  ...viewerEventEnvShape,
  ipAddress: emptyString,
});

export type PageViewEvent = z.input<typeof pageViewSchema>;

export const recordPageView = tinybird.buildIngestEndpoint({
  datasource: "page_views__v1",
  event: pageViewSchema,
});
