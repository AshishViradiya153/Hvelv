import { boundedPage } from "@hvelv/shared/api/pagination";
import { clampListPage, clampListPerPage } from "@hvelv/shared/lib/listParams";

import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";
import { QUERY_KEYS, type QueryTarget } from "@/lib/constants/tableQueryKeys";
import { isUuid } from "@/lib/utils/isUuid";

export const VERIFIED_VALUE = "1";

export type AgreementFilter = "agreement" | "file";
export type LibraryFilter = "in" | "out";

export function parseAgreementFilter(
  raw?: string | null,
): AgreementFilter | undefined {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value === "agreement" || value === "file") return value;
  return undefined;
}

export function parseLibraryFilter(
  raw?: string | null,
): LibraryFilter | undefined {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value === "in" || value === "out") return value;
  return undefined;
}

export type SearchParamSource =
  | { [key: string]: string | string[] | undefined }
  | URLSearchParams
  | {
      get: (key: string) => string | null;
      getAll?: ((key: string) => string[]) | undefined;
    };

function isSearchParamsLike(source: SearchParamSource): source is {
  get: (key: string) => string | null;
  getAll?: ((key: string) => string[]) | undefined;
} {
  return (
    typeof source === "object" &&
    "get" in source &&
    typeof source.get === "function"
  );
}

export function readSearchParamString(
  source: SearchParamSource,
  key: string,
): string | undefined {
  if (isSearchParamsLike(source)) {
    return source.get(key) || undefined;
  }
  const raw = source[key];
  return typeof raw === "string" && raw.trim() !== "" ? raw : undefined;
}

export function readSearchParamAll(
  source: SearchParamSource,
  key: string,
): string[] {
  if (isSearchParamsLike(source)) {
    if (typeof source.getAll === "function") {
      return source.getAll(key);
    }
    const single = source.get(key);
    return single ? [single] : [];
  }
  const raw = source[key];
  if (Array.isArray(raw)) {
    return raw.filter((value): value is string => typeof value === "string");
  }
  if (typeof raw === "string" && raw.length > 0) {
    return [raw];
  }
  return [];
}

/** Reads a comma-separated (or repeated-key) list param, e.g. `dTp=pdf,docs`. */
function readSearchParamCsv(source: SearchParamSource, key: string): string[] {
  return readSearchParamAll(source, key)
    .flatMap((value) =>
      value.split(",").flatMap((part) => {
        const trimmed = part.trim();
        return trimmed ? [trimmed] : [];
      }),
    )
    .slice(0, MAX_FILTER_IDS);
}

function tagIdParts(source: SearchParamSource): string[] {
  return readSearchParamAll(source, "tagId").flatMap((value) =>
    value
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part.length > 0),
  );
}

/** True when any tagId part is present but not a uuid (seeds skip then). */
export function hasInvalidTagIdParam(source: SearchParamSource): boolean {
  return tagIdParts(source).some((part) => !isUuid(part));
}

export function readTagIds(source: SearchParamSource): string[] {
  // Filter before capping: malformed ids must neither reach uuid columns
  // nor consume cap slots ahead of valid ones.
  return tagIdParts(source).filter(isUuid).slice(0, MAX_FILTER_IDS);
}

function readSearchParamInt(
  source: SearchParamSource,
  key: string,
  fallback: number,
): number {
  const raw = readSearchParamString(source, key);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return clampListPage(Number.isFinite(parsed) ? parsed : fallback);
}

/** `readSearchParamInt` capped at `max` (default 100) so clients can't ask for unbounded page sizes. */
function readSearchParamPerPage(
  source: SearchParamSource,
  key: string,
  fallback: number,
  max = 100,
): number {
  const raw = readSearchParamString(source, key);
  if (!raw)
    return clampListPerPage(fallback, {
      defaultPerPage: fallback,
      maxPerPage: max,
    });
  const parsed = Number.parseInt(raw, 10);
  return clampListPerPage(Number.isFinite(parsed) ? parsed : fallback, {
    defaultPerPage: fallback,
    maxPerPage: max,
  });
}

export function readPageParams(
  source: SearchParamSource,
  options: {
    defaultPerPage?: number | undefined;
    maxPerPage?: number | undefined;
  } = {},
): { page: number; perPage: number } {
  const perPage = readSearchParamPerPage(
    source,
    "perPage",
    options.defaultPerPage ?? 10,
    options.maxPerPage ?? 100,
  );
  const window = boundedPage(readSearchParamInt(source, "page", 1), perPage, {
    maxPerPage: options.maxPerPage ?? 100,
  });
  return { page: window.page, perPage: window.perPage };
}

export function readOptionalPageParams(
  source: SearchParamSource,
  options: {
    defaultPerPage?: number | undefined;
    maxPerPage?: number | undefined;
  } = {},
): { page: number; perPage: number } | undefined {
  if (
    readSearchParamString(source, "page") === undefined &&
    readSearchParamString(source, "perPage") === undefined
  ) {
    return undefined;
  }
  return readPageParams(source, options);
}

export type CreatedAtFilterOptions = {
  createdFrom?: Date | undefined;
  createdToExclusive?: Date | undefined;
};

function parseCreatedAtIso(value: string | undefined | null): Date | undefined {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return undefined;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

// Default lenient (client); server handlers pass a strict resolver.
export type CreatedAtBoundResolver = (
  raw: string,
  role: "start" | "end",
) => Date | undefined;

const lenientBoundResolver: CreatedAtBoundResolver = (raw) =>
  parseCreatedAtIso(raw);

function createdAtBounds(
  fromIso?: string | null,
  toIso?: string | null,
  resolver: CreatedAtBoundResolver = lenientBoundResolver,
): CreatedAtFilterOptions | undefined {
  const fromTrimmed = typeof fromIso === "string" ? fromIso.trim() : "";
  const toTrimmed = typeof toIso === "string" ? toIso.trim() : "";
  const createdFrom = fromTrimmed ? resolver(fromTrimmed, "start") : undefined;
  const createdToExclusive = toTrimmed ? resolver(toTrimmed, "end") : undefined;
  if (!createdFrom && !createdToExclusive) return undefined;
  return { createdFrom, createdToExclusive };
}

export function createdAtFilters(
  params: {
    fCf?: string | null | undefined;
    fCt?: string | null | undefined;
    dCf?: string | null | undefined;
    dCt?: string | null | undefined;
    cCf?: string | null | undefined;
    cCt?: string | null | undefined;
  },
  resolver?: CreatedAtBoundResolver,
): {
  folders: CreatedAtFilterOptions | undefined;
  documents: CreatedAtFilterOptions | undefined;
  content: CreatedAtFilterOptions | undefined;
} {
  return {
    folders: createdAtBounds(params.fCf, params.fCt, resolver),
    documents: createdAtBounds(params.dCf, params.dCt, resolver),
    content: createdAtBounds(params.cCf, params.cCt, resolver),
  };
}

export type DateFilterIso = {
  fromIso?: string | undefined;
  toIso?: string | undefined;
};

export type DateFilterKeys = {
  from: string;
  to: string;
};

export const EXPIRES_DATE_KEYS = {
  from: QUERY_KEYS.links.expiresFrom,
  to: QUERY_KEYS.links.expiresTo,
} satisfies DateFilterKeys;

function dateFilterIsoFromKeys(
  source: SearchParamSource,
  keys: DateFilterKeys,
): DateFilterIso {
  return {
    fromIso: readSearchParamString(source, keys.from),
    toIso: readSearchParamString(source, keys.to),
  };
}

export function resolveDateFilterFromKeys(
  source: SearchParamSource,
  keys: DateFilterKeys,
  resolver?: CreatedAtBoundResolver,
): CreatedAtFilterOptions | undefined {
  const { fromIso, toIso } = dateFilterIsoFromKeys(source, keys);
  return createdAtBounds(fromIso, toIso, resolver);
}

export function resolveDateFilter(
  source: SearchParamSource,
  target: QueryTarget,
  resolver?: CreatedAtBoundResolver,
): CreatedAtFilterOptions | undefined {
  const keys = QUERY_KEYS[target];
  return resolveDateFilterFromKeys(
    source,
    {
      from: keys.createdFrom,
      to: keys.createdTo,
    },
    resolver,
  );
}

export function linkExpiresFilter(
  source: SearchParamSource,
  resolver?: CreatedAtBoundResolver,
): CreatedAtFilterOptions | undefined {
  return resolveDateFilterFromKeys(source, EXPIRES_DATE_KEYS, resolver);
}

function hasDateFilter(params: DateFilterIso): boolean {
  return Boolean(params.fromIso || params.toIso);
}

export function dateFilterTimestamps(
  params: DateFilterIso,
): { since?: number | undefined; until?: number | undefined } | undefined {
  const bounds = createdAtBounds(params.fromIso, params.toIso);
  if (!bounds?.createdFrom && !bounds?.createdToExclusive) return undefined;
  return {
    ...(bounds.createdFrom && { since: bounds.createdFrom.getTime() }),
    ...(bounds.createdToExclusive && {
      until: bounds.createdToExclusive.getTime(),
    }),
  };
}

export function dateFilterUrlForKeys(
  keys: DateFilterKeys,
  params: DateFilterIso,
): Record<string, string | undefined> {
  return {
    [keys.from]: params.fromIso,
    [keys.to]: params.toIso,
  };
}

export function dateFilterUrlParams(
  target: QueryTarget,
  params: DateFilterIso,
): Record<string, string | undefined> {
  const keys = QUERY_KEYS[target];
  return dateFilterUrlForKeys(
    { from: keys.createdFrom, to: keys.createdTo },
    params,
  );
}

export function readVerifiedOnly(
  source: SearchParamSource,
  key: string = QUERY_KEYS.documentVisits.verifiedOnly,
): boolean {
  return readSearchParamString(source, key) === VERIFIED_VALUE;
}

export function setFlagParam(
  params: URLSearchParams,
  active: boolean | undefined,
  key: string,
): void {
  if (active) params.set(key, VERIFIED_VALUE);
}

export function setVerifiedParam(
  params: URLSearchParams,
  active: boolean,
  key: string,
): void {
  setFlagParam(params, active, key);
}

const VIEWER_FILTER_KEY = "viewer";

export function readViewerFilter(
  source: SearchParamSource,
  key: string = VIEWER_FILTER_KEY,
): string | undefined {
  const raw = readSearchParamString(source, key);
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  return trimmed || undefined;
}

export function setViewerParam(params: URLSearchParams, viewer?: string): void {
  if (viewer) {
    params.set(VIEWER_FILTER_KEY, viewer);
  }
}

export type YesNoFilter = "yes" | "no";

export type ViewerListFilters = {
  downloadedOnly: boolean;
  invited?: YesNoFilter | undefined;
  internal?: YesNoFilter | undefined;
  roomId?: string | undefined;
};

export function toYesNoFilter(value?: string): YesNoFilter | undefined {
  return value === "yes" || value === "no" ? value : undefined;
}

function readYesNoFilter(
  source: SearchParamSource,
  key: string,
): YesNoFilter | undefined {
  return toYesNoFilter(readSearchParamString(source, key));
}

/** Non-date, non-tag, non-verification contact filters; one definition for the list and the export. */
export function readViewerListFilters(
  source: SearchParamSource,
): ViewerListFilters {
  return {
    downloadedOnly:
      readSearchParamString(source, QUERY_KEYS.viewers.downloaded) === "1",
    invited: readYesNoFilter(source, QUERY_KEYS.viewers.invited),
    internal: readYesNoFilter(source, QUERY_KEYS.viewers.internal),
    roomId:
      readSearchParamString(source, QUERY_KEYS.viewers.room)?.trim() ||
      undefined,
  };
}

export type VisitOptions = {
  page: number;
  perPage: number;
  since?: Date | undefined;
  until?: Date | undefined;
};

export function parseVisitParams(
  source: SearchParamSource,
  options?: {
    pageKey?: string | undefined;
    perPageKey?: string | undefined;
    defaultPerPage?: number | undefined;
    /** Strict server resolver: ISO/date-only bounds parse in-zone; invalid throws. */
    boundResolver?: CreatedAtBoundResolver | undefined;
  },
): VisitOptions {
  const pageKey = options?.pageKey ?? "page";
  const perPageKey = options?.perPageKey ?? "perPage";
  const page = readSearchParamInt(source, pageKey, 1);
  const perPage = readSearchParamPerPage(
    source,
    perPageKey,
    options?.defaultPerPage ?? 10,
  );

  function parseEpochMillis(raw: string | undefined): number | undefined {
    if (raw === undefined || !/^-?\d+$/.test(raw)) return undefined;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : undefined;
  }

  const sinceRaw = readSearchParamString(source, "since");
  const untilRaw = readSearchParamString(source, "until");

  if (options?.boundResolver) {
    const resolver = options.boundResolver;
    return {
      page,
      perPage,
      since: sinceRaw?.trim() ? resolver(sinceRaw.trim(), "start") : undefined,
      until: untilRaw?.trim() ? resolver(untilRaw.trim(), "end") : undefined,
    };
  }

  const sinceMs = parseEpochMillis(sinceRaw);
  const untilMs = parseEpochMillis(untilRaw);

  return {
    page,
    perPage,
    since: sinceMs === undefined ? undefined : new Date(sinceMs),
    until: untilMs === undefined ? undefined : new Date(untilMs),
  };
}

export type ListOptions = {
  cCf?: string | undefined;
  cCt?: string | undefined;
  contentPage: number;
  contentPerPage: number;
  contentSort?: string | undefined;
  contentName?: string | undefined;
  foldersPage: number;
  foldersPerPage: number;
  foldersSort?: string | undefined;
  foldersName?: string | undefined;
  fCf?: string | undefined;
  fCt?: string | undefined;
  documentsPage: number;
  documentsPerPage: number;
  documentsSort?: string | undefined;
  documentsName?: string | undefined;
  dCf?: string | undefined;
  dCt?: string | undefined;
  documentsUser?: string | undefined;
  documentsDataRoom?: string | undefined;
  documentsUploadedBy?: string | undefined;
  documentsTypes?: string[] | undefined;
  documentsViewStatus?: string | undefined;
  documentsLinkStatus?: string | undefined;
  documentsAgreement?: string | undefined;
  documentsLibrary?: string | undefined;
};

export function parseListParams(source: SearchParamSource): ListOptions {
  const f = QUERY_KEYS.folders;
  const d = QUERY_KEYS.documents;
  const c = QUERY_KEYS.content;

  return {
    contentPage: readSearchParamInt(source, c.page, 1),
    contentPerPage: readSearchParamPerPage(source, c.perPage, 20),
    contentSort: readSearchParamString(source, c.sort),
    contentName: readSearchParamString(source, c.name),
    cCf: readSearchParamString(source, c.createdFrom),
    cCt: readSearchParamString(source, c.createdTo),
    foldersPage: readSearchParamInt(source, f.page, 1),
    foldersPerPage: readSearchParamPerPage(source, f.perPage, 10),
    foldersSort: readSearchParamString(source, f.sort),
    foldersName: readSearchParamString(source, f.name),
    fCf: readSearchParamString(source, f.createdFrom),
    fCt: readSearchParamString(source, f.createdTo),
    documentsPage: readSearchParamInt(source, d.page, 1),
    documentsPerPage: readSearchParamPerPage(source, d.perPage, 10),
    documentsSort: readSearchParamString(source, d.sort),
    documentsName: readSearchParamString(source, d.name),
    dCf: readSearchParamString(source, d.createdFrom),
    dCt: readSearchParamString(source, d.createdTo),
    documentsUser: readSearchParamString(source, d.user),
    documentsDataRoom: (() => {
      const value = readSearchParamString(source, d.dataroom);
      return value && isUuid(value) ? value : undefined;
    })(),
    documentsUploadedBy: readSearchParamString(source, d.uploadedBy),
    documentsTypes: readSearchParamCsv(source, d.types),
    documentsViewStatus: readSearchParamString(source, d.viewStatus),
    documentsLinkStatus: readSearchParamString(source, d.linkStatus),
    documentsAgreement: readSearchParamString(source, d.agreement),
    documentsLibrary: readSearchParamString(source, d.library),
  };
}

export function hasInvalidContentFilterParams(
  params: ReturnType<typeof parseListParams>,
): boolean {
  const view = params.documentsViewStatus?.trim();
  const link = params.documentsLinkStatus?.trim();
  const uploadedBy = params.documentsUploadedBy?.trim();
  const agreement = params.documentsAgreement?.trim();
  const library = params.documentsLibrary?.trim();
  return (
    (view !== undefined && view !== "viewed" && view !== "unviewed") ||
    (link !== undefined && link !== "linked" && link !== "unlinked") ||
    (uploadedBy !== undefined &&
      uploadedBy !== "viewer" &&
      uploadedBy !== "member") ||
    (agreement !== undefined &&
      agreement !== "agreement" &&
      agreement !== "file") ||
    (library !== undefined && library !== "in" && library !== "out") ||
    (params.documentsUser !== undefined && !isUuid(params.documentsUser))
  );
}

export function hasContentFilters(
  params: ListOptions,
  extra?: { tagIds?: string[] | undefined },
): boolean {
  return Boolean(
    params.contentName ||
    params.documentsUser ||
    params.documentsDataRoom ||
    params.documentsUploadedBy ||
    (params.documentsTypes && params.documentsTypes.length > 0) ||
    params.documentsViewStatus ||
    params.documentsLinkStatus ||
    params.documentsAgreement ||
    params.documentsLibrary ||
    hasDateFilter({ fromIso: params.cCf, toIso: params.cCt }) ||
    extra?.tagIds?.length,
  );
}
