import { z } from "zod";

import { tinybird } from "@/lib/tinybird/client";
import { emptyString } from "@/lib/tinybird/emptyString";

const linkClickSchema = z.object({
  id: z.string(),
  timestamp: z.string(), // ISO string
  linkId: z.string(),
  viewId: emptyString,
  viewerId: emptyString,
  documentId: emptyString,
  dataroomId: emptyString,
  organizationId: z.string().min(1),
  pageNumber: z.string().optional(),
  versionNumber: z
    .number()
    .int()
    .min(1)
    .max(2_147_483_647)
    .optional()
    .default(1),
  href: z.string(), // The href as written in the document, before any redirect
  redirectUrl: z.string(), // Where that href actually sent the viewer
  referer: z.string().optional().default("(direct)"),
  refererUrl: z.string().optional().default("(direct)"),
});
export type LinkClickEvent = z.input<typeof linkClickSchema>;

export const recordLinkClick = tinybird.buildIngestEndpoint({
  datasource: "link_clicks__v1",
  event: linkClickSchema,
});
