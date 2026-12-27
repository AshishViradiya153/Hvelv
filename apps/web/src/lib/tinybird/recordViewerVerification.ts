import { z } from "zod";

import { tinybird } from "@/lib/tinybird/client";

/** `viewedAt` is the visit's time, not the grant's, so the relation shares the audit log's order. */
const verificationGrantSchema = z.object({
  id: z.string(),
  viewId: z.string(),
  organizationId: z.string().min(1),
  dataroomId: z.string(),
  viewedAt: z.string(),
  time: z.string(),
});

export const recordViewerVerification = tinybird.buildIngestEndpoint({
  datasource: "viewer_verification__v1",
  event: verificationGrantSchema,
});
