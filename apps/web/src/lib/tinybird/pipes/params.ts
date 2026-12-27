import { z } from "zod";

export const tinybirdDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/)
  .refine((value) => {
    const parsed = new Date(`${value.replace(" ", "T")}Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString() === `${value.replace(" ", "T")}Z`
    );
  }, "Invalid calendar date");

/** A closed time range. A blank bound is dropped by the client, not sent. */
export const range = {
  since: tinybirdDateTime.optional(),
  until: tinybirdDateTime.optional(),
};

export const versionScope = {
  versionNumber: z.number().int().optional(),
  versionNumbers: z.array(z.number().int()).optional(),
};

/** Privacy-redacted fields arrive absent rather than null. */
export const nullableText = z
  .string()
  .nullish()
  .transform((value) => value ?? "");

/** View-keyed pipes read an empty list as "no views", not "all"; the client must not drop an empty list. */
export const viewIds = z.array(z.string()).min(1);

/** A dataroom-scoped query: which room, optionally which link, group and window. */
export const dataroomScope = z
  .object({
    organizationId: z.string().min(1),
    dataroomId: z.string().min(1),
    linkId: z.string().optional(),
    groupId: z.string().optional(),
    start: tinybirdDateTime.optional(),
    end: tinybirdDateTime.optional(),
  })
  .strict();

/** Dataroom scope narrowed to proven visits inside Tinybird, not ids in the query string. */
export const dataroomVerifiedScope = dataroomScope.extend({
  verifiedOnly: z.boolean().optional(),
});

export const listPaging = {
  limit: z.number().int().min(1).max(1000).optional(),
  offset: z.number().int().min(0).max(100_000).optional(),
  cursorTime: tinybirdDateTime.optional(),
  cursorId: z.string().optional(),
};
