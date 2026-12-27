import { z } from "zod";

import { tinybird } from "@/lib/tinybird/client";
import { range } from "@/lib/tinybird/pipes/params";

export const getPageDurations = tinybird.buildPipe({
  pipe: "viewer_page_durations__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      viewerId: z.string(),
      documentIds: z.array(z.string()).optional(),
      viewIds: z.array(z.string()).min(1),
      ...range,
    })
    .strict(),
  data: z.object({
    documentId: z.string(),
    sumDuration: z.number(),
  }),
});

export const getVideoDurations = tinybird.buildPipe({
  pipe: "viewer_video_durations__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      viewerId: z.string(),
      documentIds: z.array(z.string()).optional(),
      viewIds: z.array(z.string()).min(1),
      ...range,
    })
    .strict(),
  data: z.object({
    documentId: z.string(),
    sumDuration: z.number(),
    uniqueDuration: z.number(),
  }),
});
