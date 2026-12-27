import "server-only";

import {
  createdAtFilters,
  parseAgreementFilter,
  parseLibraryFilter,
  parseListParams,
} from "@/features/content/shared/tables/params/tableParams";
import type { ContentHydrateFlags } from "@/lib/api/contentInclude";
import { ApiError } from "@/lib/api/errors";
import type { ContentFilter } from "@/lib/constants";
import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { timezoneBoundResolver } from "@/lib/localization/apiTz";
import { isUuid } from "@/lib/utils/isUuid";

/** Fail-closed filter-param validation: invalid enum/UUID filters must 400, never silently widen scope. */

/** Parse a comma-separated UUID list param: every entry must be a UUID and
 * the count must fit `max`; malformed input 400s instead of being dropped. */
export function parseUuidListParam(
  raw: string | null,
  name: string,
  opts?: { max?: number | undefined },
): string[] {
  if (!raw) return [];
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (!isUuid(part)) {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid ${name}: ${String(part)}`,
      });
    }
  }
  if (opts?.max !== undefined && parts.length > opts.max) {
    throw new ApiError({
      code: "bad_request",
      message: `Too many ${name} requested. Maximum is ${opts.max}.`,
    });
  }
  return parts;
}
/** Every `tagId` part (repeated keys and csv) must be a uuid: malformed
 * must 400, never silently drop to an unfiltered list. */
export function assertValidTagIdParams(searchParams: URLSearchParams): void {
  for (const raw of searchParams.getAll("tagId")) {
    for (const part of raw.split(",")) {
      const trimmed = part.trim();
      if (trimmed && !isUuid(trimmed)) {
        throw new ApiError({
          code: "bad_request",
          message: `Invalid tagId filter: ${String(trimmed)}`,
        });
      }
    }
  }
}

/** Shared getContentNodes list-arg mapping for the org + room content list
 * handlers (scope/activeFilter/folderId/tagIds stay per-handler). */
export function contentListArgs(
  listParams: ReturnType<typeof parseListParams>,
  timeZone: string,
  viewStatus: "viewed" | "unviewed" | undefined,
  linkStatus: "linked" | "unlinked" | undefined,
  hydrate: ContentHydrateFlags,
) {
  return {
    page: listParams.contentPage,
    perPage: listParams.contentPerPage,
    sort: listParams.contentSort,
    name: listParams.contentName,
    createdAt: createdAtFilters(listParams, timezoneBoundResolver(timeZone))
      .content,
    ownerId: listParams.documentsUser,
    uploadedBy: listParams.documentsUploadedBy,
    fileTypes: listParams.documentsTypes,
    viewStatus,
    linkStatus,
    agreement: parseAgreementFilter(listParams.documentsAgreement),
    library: parseLibraryFilter(listParams.documentsLibrary),
    hydrate,
  };
}

/** Export keyset window: `after` is the last served row's sort value (ISO date
 *  for library/personal createdAt order, position key for rooms) plus its id.
 *  `knownTotal` lets later pages reuse page 1's COUNT instead of re-counting. */
export function parseContentAfterParams(
  searchParams: URLSearchParams,
  opts: { atIsDate: boolean },
): {
  after?: { at: string; id: string } | undefined;
  knownTotal?: number | undefined;
} {
  const rawTotal = searchParams.get("knownTotal")?.trim();
  let knownTotal: number | undefined;
  if (rawTotal) {
    const parsed = Number(rawTotal);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid knownTotal: ${rawTotal}`,
      });
    }
    knownTotal = parsed;
  }
  const at = searchParams.get("after")?.trim();
  const id = searchParams.get("afterId")?.trim();
  if (!at && !id) return { knownTotal };
  if (!at || !id || !isUuid(id)) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Invalid after cursor: `after` and a UUID `afterId` are required together",
    });
  }
  if (opts.atIsDate && Number.isNaN(Date.parse(at))) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid after cursor: `after` must be an ISO date",
    });
  }
  return { after: { at, id }, knownTotal };
}

export function parseContentListFilters(searchParams: URLSearchParams): {
  activeFilter: ContentFilter;
  viewStatus: "viewed" | "unviewed" | undefined;
  linkStatus: "linked" | "unlinked" | undefined;
} {
  const rawFilter = searchParams.get("activeFilter")?.trim();
  if (rawFilter && rawFilter !== "organization" && rawFilter !== "deleted") {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid activeFilter: ${rawFilter}`,
    });
  }
  const keys = QUERY_KEYS.documents;
  const rawView = searchParams.get(keys.viewStatus)?.trim();
  if (rawView && rawView !== "viewed" && rawView !== "unviewed") {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid viewStatus: ${rawView}`,
    });
  }
  const rawLink = searchParams.get(keys.linkStatus)?.trim();
  if (rawLink && rawLink !== "linked" && rawLink !== "unlinked") {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid linkStatus: ${rawLink}`,
    });
  }
  // uploadedBy is an enum (viewer|member), NOT a uuid — uuids pass the old
  // check then widen silently; user/dataroom/tag ids are uuid columns.
  const rawUploadedBy = searchParams.get(keys.uploadedBy)?.trim();
  if (
    rawUploadedBy &&
    rawUploadedBy !== "viewer" &&
    rawUploadedBy !== "member"
  ) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid uploadedBy filter: ${rawUploadedBy}`,
    });
  }
  for (const key of [keys.user, keys.dataroom]) {
    const raw = searchParams.get(key)?.trim();
    if (raw && !isUuid(raw)) {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid ${key} filter: ${String(raw)}`,
      });
    }
  }
  assertValidTagIdParams(searchParams);
  const rawAgreement = searchParams.get(keys.agreement)?.trim();
  if (rawAgreement && rawAgreement !== "agreement" && rawAgreement !== "file") {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid agreement filter: ${rawAgreement}`,
    });
  }
  const rawLibrary = searchParams.get(keys.library)?.trim();
  if (rawLibrary && rawLibrary !== "in" && rawLibrary !== "out") {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid library filter: ${rawLibrary}`,
    });
  }
  const rawSpace = searchParams.get("space")?.trim();
  if (rawSpace && rawSpace !== "personal" && rawSpace !== "library") {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid space filter: ${rawSpace}`,
    });
  }
  return {
    activeFilter: rawFilter === "deleted" ? "deleted" : "organization",
    viewStatus:
      rawView === "viewed" || rawView === "unviewed" ? rawView : undefined,
    linkStatus:
      rawLink === "linked" || rawLink === "unlinked" ? rawLink : undefined,
  };
}

export function resolveRootishParentId(
  value: string | null | undefined,
): string | null {
  if (value === "root" || value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === "root") return null;
  return trimmed;
}

/** Query-string open folder; empty/missing → undefined (caller treats as root). */
export function parseOpenFolderParam(
  searchParams: URLSearchParams,
): string | undefined {
  const raw =
    searchParams.get("parentId") ??
    searchParams.get("folderId") ??
    searchParams.get("parent_id") ??
    searchParams.get("folder_id");
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === "root") return undefined;
  if (!isUuid(trimmed)) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid folderId: ${String(trimmed)}`,
    });
  }
  return trimmed;
}

/** CSV `excludeFolderIds`: uuids only, capped; malformed entries dropped,
 * so raw strings never reach uuid columns. */
export function parseExcludeFolderIds(
  searchParams: URLSearchParams,
): string[] | undefined {
  const raw = searchParams.get("excludeFolderIds");
  if (!raw) return undefined;
  const ids = raw
    .split(",")
    .map((id) => id.trim())
    .filter(isUuid)
    .slice(0, MAX_FILTER_IDS);
  return ids.length > 0 ? ids : undefined;
}

export function parseTreeParentParam(
  searchParams: URLSearchParams,
): string | null {
  const raw =
    searchParams.get("parentId") ??
    searchParams.get("folderId") ??
    searchParams.get("parent_id") ??
    searchParams.get("folder_id");
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed === "root") return null;
  if (!isUuid(trimmed)) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid folderId: ${String(trimmed)}`,
    });
  }
  return trimmed;
}

type Body = Record<string, unknown>;

function firstString(body: Body, keys: string[]): string | null | undefined {
  for (const key of keys) {
    if (!(key in body)) continue;
    const v = body[key];
    if (v === null) return null;
    if (typeof v === "string") return v;
  }
  return undefined;
}

/** `undefined` when no placement key was present, `null` for an explicit root. */
export function pickParentIdFromBody(body: Body): string | null | undefined {
  const present = ["parentId", "parent_id", "folderId", "folder_id"].filter(
    (key) => key in body,
  );
  if (present.length === 0) return undefined;
  const resolved = new Set<string | null>();
  for (const key of present) {
    const raw = firstString(body, [key]);
    if (raw !== undefined) resolved.add(resolveRootishParentId(raw));
  }
  if (resolved.size > 1) {
    throw new ApiError({
      code: "bad_request",
      message: "Conflicting parent placement fields",
    });
  }
  return [...resolved][0] ?? undefined;
}

export function bodyHasParentId(body: Body): boolean {
  return (
    "parentId" in body ||
    "parent_id" in body ||
    "folderId" in body ||
    "folder_id" in body
  );
}

export function pickInsertPlacement(data: {
  before_node_id?: string | null | undefined;
  beforeNodeId?: string | null | undefined;
  after_node_id?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  into_section_id?: string | null | undefined;
  intoSectionId?: string | null | undefined;
}): {
  beforeNodeId: string | null;
  afterNodeId: string | null;
  intoSectionId: string | null;
} {
  return {
    beforeNodeId: data.beforeNodeId ?? data.before_node_id ?? null,
    afterNodeId: data.afterNodeId ?? data.after_node_id ?? null,
    intoSectionId: data.intoSectionId ?? data.into_section_id ?? null,
  };
}
