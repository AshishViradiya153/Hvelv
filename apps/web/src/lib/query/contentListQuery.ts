import type { ContentFilter } from "@/lib/constants";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

export type ContentListQuery = {
  /** Selective hydrate grammar (`nodes[,tags|datarooms|counts]`); default full. */
  include?: string | undefined;
  folderId?: string | null | undefined;
  tagIds?: string[] | undefined;
  activeFilter?: ContentFilter | undefined;
  page: number;
  perPage: number;
  sort?: string | undefined;
  name?: string | undefined;
  cCf?: string | undefined;
  cCt?: string | undefined;
  ownerId?: string | undefined;
  dataroom?: string | undefined;
  uploadedBy?: string | undefined;
  types?: string[] | undefined;
  viewStatus?: string | undefined;
  linkStatus?: string | undefined;
  agreement?: string | undefined;
  library?: string | undefined;
  /** Keyset window after the last served row (default order only). */
  after?: string | undefined;
  afterId?: string | undefined;
  /** Page 1's total, reused by later export pages instead of re-counting. */
  knownTotal?: number | undefined;
};

/** Always `include=nodes`: one record feeds ContentTable and SSR. */
export function buildContentParams(
  params: ContentListQuery,
): Record<string, string> {
  const contentKeys = QUERY_KEYS.content;
  const documentKeys = QUERY_KEYS.documents;
  const query: Record<string, string> = {
    activeFilter: params.activeFilter ?? "organization",
    include: params.include ?? "nodes",
  };
  if (params.folderId) {
    query["parentId"] = params.folderId;
    query["folderId"] = params.folderId;
  }
  const tagIds = (params.tagIds ?? []).flatMap((tagId) => {
    const trimmed = typeof tagId === "string" ? tagId.trim() : "";
    return trimmed ? [trimmed] : [];
  });
  if (tagIds.length > 0) query["tagId"] = tagIds.join(",");
  query[contentKeys.page] = String(params.page);
  query[contentKeys.perPage] = String(params.perPage);
  if (params.sort) query[contentKeys.sort] = params.sort;
  if (params.name) query[contentKeys.name] = params.name;
  if (params.cCf) query[contentKeys.createdFrom] = params.cCf;
  if (params.cCt) query[contentKeys.createdTo] = params.cCt;
  if (params.ownerId) query[documentKeys.user] = params.ownerId;
  if (params.dataroom) query[documentKeys.dataroom] = params.dataroom;
  if (params.uploadedBy) query[documentKeys.uploadedBy] = params.uploadedBy;
  if (params.types?.length) {
    query[documentKeys.types] = params.types.join(",");
  }
  if (params.viewStatus) {
    query[documentKeys.viewStatus] = params.viewStatus;
  }
  if (params.linkStatus) {
    query[documentKeys.linkStatus] = params.linkStatus;
  }
  if (params.agreement) {
    query[documentKeys.agreement] = params.agreement;
  }
  if (params.library) query[documentKeys.library] = params.library;
  if (params.after) query["after"] = params.after;
  if (params.afterId) query["afterId"] = params.afterId;
  if (params.knownTotal !== undefined) {
    query["knownTotal"] = String(params.knownTotal);
  }
  return query;
}

export function toContentQueryString(params: ContentListQuery): string {
  return new URLSearchParams(buildContentParams(params)).toString();
}
