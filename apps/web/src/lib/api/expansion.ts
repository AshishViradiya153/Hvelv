import "server-only";

import {
  expandParamSchema,
  fieldsParamSchema,
} from "@hvelv/shared/api/pagination";

import { ApiError } from "@/lib/api/errors";

export { expandParamSchema, fieldsParamSchema };

function parseCsvAllowlist(
  raw: string | null | undefined,
  allowed: readonly string[],
  kind: "expand value(s)" | "field(s)",
): string[] {
  if (raw == null || raw.trim() === "") return [];
  const items = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const bad = items.filter((i) => !allowed.includes(i));
  if (bad.length > 0) {
    throw new ApiError({
      code: "bad_request",
      message: `Unsupported ${kind}: ${bad.join(", ")}. Allowed: ${
        allowed.join(", ") || "none"
      }`,
    });
  }
  return [...new Set(items)];
}

export function parseExpandQuery(
  raw: string | null | undefined,
  allowed: readonly string[],
): string[] {
  return parseCsvAllowlist(raw, allowed, "expand value(s)");
}

/** Sparse `fields[]` view: only the requested top-level keys are returned. */
export function parseFieldsQuery(
  raw: string | null | undefined,
  allowed: readonly string[],
): string[] {
  return parseCsvAllowlist(raw, allowed, "field(s)");
}

export function projectFields(
  obj: Record<string, unknown>,
  fields: readonly string[],
): Record<string, unknown> {
  if (fields.length === 0) return obj;
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (field in obj) out[field] = obj[field];
  }
  return out;
}
