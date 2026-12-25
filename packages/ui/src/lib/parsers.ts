import type { RowData } from "@tanstack/react-table";
import { safeDestr } from "destr";
import { createParser, parseAsArrayOf, parseAsString } from "nuqs/server";
import { z } from "zod";

import type { JsonValue } from "@hvelv/shared/lib/jsonValue";

import { type ExtendedColumnSort } from "../types/dataTable";

export const MAX_SORT_COLUMNS = 3;
export const MAX_FILTER_VALUES = 500;

const sortingItemSchema = z.object({
  id: z.string(),
  desc: z.boolean(),
});

export function createBoundedArrayParser(max = MAX_FILTER_VALUES) {
  const base = parseAsArrayOf(parseAsString);
  return createParser<string[]>({
    parse: (value) => {
      const parsed = base.parse(value);
      return parsed ? parsed.slice(0, max) : null;
    },
    serialize: (value) => base.serialize(value.slice(0, max)),
    eq: (a, b) => a.length === b.length && a.every((item, i) => item === b[i]),
  });
}

export const getSortingStateParser = <TData extends RowData>(
  columnIds?: string[] | Set<string>,
) => {
  const validKeys = columnIds
    ? columnIds instanceof Set
      ? columnIds
      : new Set(columnIds)
    : null;

  return createParser({
    parse: (value) => {
      try {
        const parsed = safeDestr<JsonValue>(value);
        const result = z
          .array(sortingItemSchema)
          .max(MAX_SORT_COLUMNS)
          .safeParse(parsed);

        if (!result.success) return null;

        if (validKeys && result.data.some((item) => !validKeys.has(item.id))) {
          return null;
        }

        return result.data as ExtendedColumnSort<TData>[];
      } catch {
        return null;
      }
    },
    serialize: (value) => JSON.stringify(value),
    eq: (a, b) =>
      a.length === b.length &&
      a.every(
        (item, index) =>
          item.id === b[index]?.id && item.desc === b[index].desc,
      ),
  });
};
