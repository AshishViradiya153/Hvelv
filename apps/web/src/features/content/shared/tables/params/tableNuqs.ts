import { createParser, parseAsArrayOf, parseAsString } from "nuqs";

import { MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import { clampListPage, clampListPerPage } from "@hvelv/shared/lib/listParams";
import {
  flushNuqsUpdates,
  NUQS_OPTIONS,
  type NuqsUpdate,
} from "@hvelv/shared/lib/nuqs";
import { getSortingStateParser } from "@hvelv/ui/lib/parsers";
import type { ExtendedColumnSort } from "@hvelv/ui/types/dataTable";

import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";
import { QUERY_KEYS, type QueryTarget } from "@/lib/constants/tableQueryKeys";
import type { ColumnSortParam } from "@/lib/parsers/columnSortParam";

export { NUQS_OPTIONS, flushNuqsUpdates, type NuqsUpdate };

export const dateFilterIsoParser = parseAsString.withOptions(NUQS_OPTIONS);

export const contentFilterStringParser =
  parseAsString.withOptions(NUQS_OPTIONS);

function createBoundedArrayParser(max: number) {
  const base = parseAsArrayOf(parseAsString);
  return createParser<string[]>({
    parse: (value) => {
      const parsed = base.parse(value);
      return parsed ? parsed.slice(0, max) : null;
    },
    serialize: (value) => base.serialize(value.slice(0, max)),
    eq: (a, b) => a.length === b.length && a.every((item, i) => item === b[i]),
  }).withOptions(NUQS_OPTIONS);
}

export const tagIdsParser = createBoundedArrayParser(MAX_FILTER_IDS);

export const contentFilterArrayParser =
  createBoundedArrayParser(MAX_FILTER_IDS);

export const verifiedParamParser = parseAsString.withOptions(NUQS_OPTIONS);

function createListPageParser(defaultPage = 1) {
  return createParser<number>({
    parse(value) {
      const parsed = Number.parseInt(value, 10);
      return Number.isFinite(parsed) ? clampListPage(parsed) : null;
    },
    serialize(value) {
      return String(clampListPage(value));
    },
  })
    .withOptions(NUQS_OPTIONS)
    .withDefault(defaultPage);
}

export const listPageParser = createListPageParser();

export function getDateFilterPageKey(target: QueryTarget): string | undefined {
  const keys = QUERY_KEYS[target];
  return "page" in keys ? keys.page : undefined;
}

export const viewerEmailsParser =
  parseAsArrayOf(parseAsString).withOptions(NUQS_OPTIONS);

export const linkTableStringArrayParser =
  parseAsArrayOf(parseAsString).withOptions(NUQS_OPTIONS);

export const linkTableTextFilterParser =
  parseAsString.withOptions(NUQS_OPTIONS);

function createListPerPageParser(
  defaultPerPage: number,
  maxPerPage = MAX_PER_PAGE,
) {
  return createParser<number>({
    parse(value) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) return null;
      return clampListPerPage(parsed, { defaultPerPage, maxPerPage });
    },
    serialize(value) {
      return String(clampListPerPage(value, { defaultPerPage, maxPerPage }));
    },
  })
    .withOptions(NUQS_OPTIONS)
    .withDefault(defaultPerPage);
}

const perPageParserCache = new Map<
  string,
  ReturnType<typeof createListPerPageParser>
>();

export function getListPerPageParser(
  defaultPerPage: number,
  maxPerPage = MAX_PER_PAGE,
) {
  const cacheKey = `${defaultPerPage}:${maxPerPage}`;
  let parser = perPageParserCache.get(cacheKey);
  if (!parser) {
    parser = createListPerPageParser(defaultPerPage, maxPerPage);
    perPageParserCache.set(cacheKey, parser);
  }
  return parser;
}

export const listPerPageParser = getListPerPageParser(10, 100);

export const contentPerPageParser = getListPerPageParser(20, 100);

function createTableSortParser(defaultSort: ColumnSortParam) {
  const defaults: ExtendedColumnSort<Record<string, unknown>>[] = [
    ...defaultSort,
  ];
  return getSortingStateParser<Record<string, unknown>>()
    .withOptions(NUQS_OPTIONS)
    .withDefault(defaults);
}

const sortParserCache = new Map<
  string,
  ReturnType<typeof createTableSortParser>
>();

/** Parsers are per default-sort, so in practice this stays under table count. */
const SORT_PARSER_CACHE_LIMIT = 50;

/** Stable parser instance - nuqs breaks if parser identity changes every render. */
export function getTableSortParser(defaultSort: ColumnSortParam) {
  const key = JSON.stringify(defaultSort);
  let parser = sortParserCache.get(key);
  if (!parser) {
    if (sortParserCache.size >= SORT_PARSER_CACHE_LIMIT) {
      sortParserCache.clear();
    }
    parser = createTableSortParser(defaultSort);
    sortParserCache.set(key, parser);
  }
  return parser;
}
