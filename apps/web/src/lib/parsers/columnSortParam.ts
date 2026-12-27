import { safeDestr } from "destr";
import { z } from "zod";

import { MAX_SORT_COLUMNS } from "@hvelv/ui/lib/parsers";

import type { JsonValue } from "@/lib/types/jsonValue";

const columnSortDescriptorSchema = z.object({
  id: z.string(),
  desc: z.boolean(),
});

const columnSortParamSchema = z
  .array(columnSortDescriptorSchema)
  .max(MAX_SORT_COLUMNS)
  .transform((items) =>
    items.filter(
      (item, index) =>
        items.findIndex((other) => other.id === item.id) === index,
    ),
  );

export type ColumnSortParam = z.infer<typeof columnSortParamSchema>;

function parseDestrValue(raw: string): JsonValue {
  return safeDestr<JsonValue>(raw);
}

/** TanStack Table's sort state shape, parsed from a query string. */
export function columnSortOrDefault(
  raw: string | null | undefined,
  fallback: ColumnSortParam,
): ColumnSortParam {
  if (raw == null || raw === "") return fallback;
  try {
    const value = parseDestrValue(raw);
    const parsed = columnSortParamSchema.safeParse(value);
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

export function tryParseColumnSortParam(
  raw: string | null | undefined,
): ColumnSortParam | undefined {
  if (raw == null || raw === "") return undefined;
  try {
    const value = parseDestrValue(raw);
    const parsed = columnSortParamSchema.safeParse(value);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** Serialize sort for API/query strings; omit when equal to default (clearOnDefault parity). */
export function sortingToApiParam(
  sort: ColumnSortParam,
  defaultSort: ColumnSortParam = [],
): string | undefined {
  if (sort.length === 0) return undefined;
  const param = JSON.stringify(sort);
  if (defaultSort.length > 0 && param === JSON.stringify(defaultSort)) {
    return undefined;
  }
  return param;
}
