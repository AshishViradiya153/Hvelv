import { z } from "zod";

import { EXPORT_FORMATS } from "@hvelv/shared/lib/exportFormat";
import { dataroomIdSchema } from "@hvelv/shared/lib/ids";

/** POST /v1/exports body: each export type owns its fields (strict). */
export const createExportBodySchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("bulk-download"),
      dataroomId: dataroomIdSchema,
      emailOptIn: z
        .boolean()
        .optional()
        .describe("Send the download-ready email reminder; default true."),
    })
    .strict(),
  z
    .object({
      type: z.literal("contacts"),
      format: z
        .enum(EXPORT_FORMATS)
        .default("csv")
        .describe("Artifact format; default csv."),
    })
    .strict(),
]);
