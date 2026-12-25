import { z } from "zod";

/** Header-injection guard: a subject is one line, never CR/LF. */
export function sanitizeEmailSubject(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

export const emailSubjectSchema = z
  .string()
  .trim()
  .min(1, "Subject is required")
  .max(500, "Subject is too long")
  .refine((value) => !/[\r\n]/.test(value), "Subject must be a single line");

export const optionalEmailSubjectSchema = z
  .string()
  .trim()
  .max(500, "Subject is too long")
  .refine((value) => !/[\r\n]/.test(value), "Subject must be a single line")
  .optional();
