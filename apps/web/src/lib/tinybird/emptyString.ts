import { z } from "zod";

/** Tinybird stores a missing value as ""; normalise on the way in, not at every read. */
export const emptyString = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => value ?? "");
