import {
  createParser,
  parseAsArrayOf,
  parseAsString,
  parseAsStringEnum,
} from "nuqs";

import type { QuestionPriority, QuestionStatus } from "@hvelv/db/enums";
import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";

import type { TimeRangeOption } from "@/lib/utils/dateRange";

const LINKS_OPTS = {
  ...NUQS_OPTIONS,
  shallow: true,
} as const;

export const linksNameParser = parseAsString.withOptions(LINKS_OPTS);

const QA_OPTS = {
  ...NUQS_OPTIONS,
  shallow: true,
} as const;

export const qaStatusParser = parseAsArrayOf(
  parseAsStringEnum([
    "OPEN",
    "IN_PROGRESS",
    "ANSWERED",
    "CLOSED",
  ] satisfies readonly QuestionStatus[]),
).withOptions(QA_OPTS);

export const qaPriorityParser = parseAsArrayOf(
  parseAsStringEnum([
    "LOW",
    "NORMAL",
    "HIGH",
    "URGENT",
  ] satisfies readonly QuestionPriority[]),
).withOptions(QA_OPTS);

export const qaAssignedToParser =
  parseAsArrayOf(parseAsString).withOptions(QA_OPTS);

export const qaIsPublishedParser =
  parseAsArrayOf(parseAsString).withOptions(QA_OPTS);

export const qaDocumentIdParser =
  parseAsArrayOf(parseAsString).withOptions(QA_OPTS);

export const qaFolderIdParser =
  parseAsArrayOf(parseAsString).withOptions(QA_OPTS);

export const qaAskedByParser = parseAsString.withOptions(QA_OPTS);

const MAX_URL_PAGE = 10_000;

function boundedPageParserWithCap(options: typeof QA_OPTS) {
  return createParser<number>({
    parse(value) {
      const parsed = Number.parseInt(value, 10);
      return Number.isFinite(parsed)
        ? Math.max(1, Math.min(MAX_URL_PAGE, Math.floor(parsed)))
        : null;
    },
    serialize(value) {
      return String(
        Math.max(1, Math.min(MAX_URL_PAGE, Math.floor(value) || 1)),
      );
    },
  }).withOptions(options);
}

function boundedPerPageParserWithCap(
  options: typeof QA_OPTS,
  defaultPerPage: number,
  maxPerPage: number,
) {
  return createParser<number>({
    parse(value) {
      const parsed = Number.parseInt(value, 10);
      return Number.isFinite(parsed)
        ? Math.max(1, Math.min(maxPerPage, Math.floor(parsed)))
        : null;
    },
    serialize(value) {
      return String(
        Math.max(1, Math.min(maxPerPage, Math.floor(value) || defaultPerPage)),
      );
    },
  })
    .withOptions(options)
    .withDefault(defaultPerPage);
}

export const qaPageParser = boundedPageParserWithCap(QA_OPTS).withDefault(1);

export const qaPerPageParser = boundedPerPageParserWithCap(QA_OPTS, 10, 100);

export const qaSortParser = parseAsString.withOptions(QA_OPTS);

const ANALYTICS_OPTS = {
  ...NUQS_OPTIONS,
  shallow: true,
} as const;

export const analyticsRangeParser = parseAsStringEnum<TimeRangeOption>([
  "7d",
  "14d",
  "30d",
  "custom",
])
  .withOptions(ANALYTICS_OPTS)
  .withDefault("7d");

export const analyticsStartParser = parseAsString.withOptions(ANALYTICS_OPTS);

export const analyticsEndParser = parseAsString.withOptions(ANALYTICS_OPTS);

export const viewsGranularityParser = parseAsStringEnum<
  "day" | "week" | "month"
>(["day", "week", "month"])
  .withOptions(ANALYTICS_OPTS)
  .withDefault("week");

export const roomAnalyticsTabParser = parseAsStringEnum(["documents", "visits"])
  .withOptions(ANALYTICS_OPTS)
  .withDefault("documents");

export const groupAnalyticsTabParser = parseAsStringEnum([
  "documents",
  "visits",
])
  .withOptions(ANALYTICS_OPTS)
  .withDefault("documents");

export const auditLogTabParser = parseAsStringEnum([
  "viewer",
  "all",
]).withOptions({
  ...ANALYTICS_OPTS,
  clearOnDefault: false,
});

export const auditLogPageParser =
  boundedPageParserWithCap(ANALYTICS_OPTS).withDefault(1);

export const auditLogPerPageParser = boundedPerPageParserWithCap(
  ANALYTICS_OPTS,
  100,
  500,
);

export const tableCursorParser = parseAsString.withOptions(ANALYTICS_OPTS);
