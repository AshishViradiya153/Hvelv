import { z } from "zod";

// No per-call-site messages: the global `z.config` error map (`configureZodUserErrors`) already renders
// these with real field labels, and zod v4 types `message` as a string (not a lingui descriptor).
const INVALID_URL_MESSAGE = "Invalid URL";

// Empty string is allowed; it converts to null.
const parseUrlSchemaAllowEmpty = ({
  maxLength = 32000,
  trim = false,
}: {
  maxLength?: number | undefined;
  trim?: boolean | undefined;
} = {}) => {
  let schema = z.string();

  if (trim) {
    schema = schema.trim();
  }

  if (maxLength) {
    schema = schema.max(maxLength);
  }

  return schema
    .transform((v) => {
      const trimmed = trim ? v.trim() : v;
      return trimmed === "" ? null : trimmed;
    })
    .refine(
      (v) => {
        if (v === null) return true;
        try {
          new URL(v);
          return true;
        } catch {
          return false;
        }
      },
      { error: INVALID_URL_MESSAGE },
    )
    .nullish();
};

export const createDomainSchema = z.strictObject({
  slug: z.string().trim().min(1).max(190).describe("Name of the domain."),
  expiredUrl: parseUrlSchemaAllowEmpty({ trim: true }),
  notFoundUrl: parseUrlSchemaAllowEmpty({ trim: true }),
});

export const updateDomainSchema = z.strictObject({
  slug: z.string().trim().min(1).max(190).optional(),
  expiredUrl: parseUrlSchemaAllowEmpty({ trim: true }),
  notFoundUrl: parseUrlSchemaAllowEmpty({ trim: true }),
  primary: z.boolean().optional(),
  archived: z.boolean().optional(),
});
