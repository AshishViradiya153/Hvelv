import { z } from "zod";

import { linkIdSchema } from "@hvelv/shared/lib/ids";

/** POST /v1/datarooms/:id/index-file body, shared by the handler and the
 *  OpenAPI registry so the documented contract is the parsed one. */
export const indexFileBodySchema = z.object({
  format: z
    .string()
    .optional()
    .describe(
      "`xlsx` (default), `csv`, or `json`; unrecognized values also fall back to `xlsx`.",
    ),
  linkId: linkIdSchema.describe("Dataroom link the index is generated for."),
  columns: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .describe(
      "Columns to include (comma-separated or array); omitted = all columns. No valid column = 400.",
    ),
});
