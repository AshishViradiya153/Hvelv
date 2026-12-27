import { z } from "zod";

import { dataroomIdSchema } from "@hvelv/shared/lib/ids";

/** GET /v1/downloads query; parsed by the handler (unknown params 422). */
export const downloadsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).max(512).optional(),
  starting_after: z.string().min(1).max(512).optional(),
  ending_before: z.string().min(1).max(512).optional(),
  before: z.string().min(1).max(512).optional(),
  dataroomId: dataroomIdSchema.optional(),
  space: z.enum(["personal", "org", "all"]).optional(),
  mine: z.enum(["1", "0"]).optional(),
});

/** POST /v1/downloads/bulk-delete body; parsed by the handler (strict). */
export const bulkDeleteDownloadsBodySchema = z.strictObject({
  ids: z
    .array(z.string().trim().min(1))
    .min(1)
    .max(50)
    .describe("Ids of downloads to delete (max 50)."),
});
