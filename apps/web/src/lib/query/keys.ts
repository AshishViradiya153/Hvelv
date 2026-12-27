// Canonical React Query URL builders: hooks and SSR seeds share them so the
// server-produced default key is byte-identical to the first client key.
// Query keys stay flat URL strings; org scope is appended by `orgDataKey`.
import {
  appendLinkFacetFilters,
  mergeLinkFacetFilters,
  type LinkFacetFilters,
} from "@/features/content/shared/filters/linkFilterParams";
import {
  dateFilterUrlForKeys,
  dateFilterUrlParams,
  EXPIRES_DATE_KEYS,
  setVerifiedParam,
  type DateFilterIso,
} from "@/features/content/shared/tables/params/tableParams";
import {
  DEFAULT_TASK_BOX_FILTER,
  taskFilterToApi,
} from "@/features/datarooms/lib/tasks";
import { ACCESS_DEFAULT_PER_PAGE } from "@/features/datarooms/shared/access/accessList";
import { FEED_LIMIT } from "@/features/notifications/limits";
import {
  MEMBERS_JOINED_FROM_KEY,
  MEMBERS_JOINED_TO_KEY,
} from "@/features/organization/shared/members";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { columnSortOrDefault } from "@/lib/parsers/columnSortParam";
import {
  getApiRoomQuestionsUrl,
  getApiRoomsUrl,
  getApiTasksSummaryUrl,
} from "@/lib/utils/routes/apiRoutes";
import { appendListParams } from "@/lib/utils/routes/listParams";

/** Copy defined values into a URL; keeps page/perPage/sort ordering intact. */
function setDefinedParams(
  params: URLSearchParams,
  values: Record<string, string | undefined>,
): void {
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
}

export type ViewersListKeyOptions = {
  page?: number | undefined;
  perPage?: number | undefined;
  isArchived?: boolean | undefined;
  sort?: string | undefined;
  search?: string | undefined;
  tagIds?: string[] | undefined;
  dateFilter?: DateFilterIso | undefined;
  verifiedOnly?: boolean | undefined;
  downloadedOnly?: boolean | undefined;
  invited?: "yes" | "no" | undefined;
  internal?: "yes" | "no" | undefined;
  roomId?: string | undefined;
};

export function viewersListUrl({
  page,
  perPage,
  isArchived,
  sort,
  search,
  tagIds,
  dateFilter,
  verifiedOnly,
  downloadedOnly,
  invited,
  internal,
  roomId,
}: ViewersListKeyOptions): string {
  const params = new URLSearchParams();
  appendListParams(params, { page, perPage });
  if (isArchived) params.set("isArchived", "true");
  if (sort) params.set("sort", sort);
  if (search) params.set("search", search);
  const ids = (tagIds ?? []).flatMap((id) => {
    const trimmed = typeof id === "string" ? id.trim() : "";
    return trimmed ? [trimmed] : [];
  });
  if (ids.length > 0) params.set("tagId", ids.join(","));
  const dateParams = dateFilterUrlParams("viewers", dateFilter ?? {});
  setDefinedParams(params, dateParams);
  setVerifiedParam(
    params,
    verifiedOnly ?? false,
    QUERY_KEYS.viewers.verifiedOnly,
  );
  if (downloadedOnly) params.set(QUERY_KEYS.viewers.downloaded, "1");
  if (invited) params.set(QUERY_KEYS.viewers.invited, invited);
  if (internal) params.set(QUERY_KEYS.viewers.internal, internal);
  if (roomId) params.set(QUERY_KEYS.viewers.room, roomId);
  return `/api/v1/viewers?${params.toString()}`;
}

export type AgreementsListKeyOptions = {
  page?: number | undefined;
  perPage?: number | undefined;
  name?: string | undefined;
  isArchived?: boolean | undefined;
  includeAgreementIds?: string[] | undefined;
  createdAt?: DateFilterIso | undefined;
  ownerId?: string | undefined;
  hasLinksOnly?: boolean | undefined;
  sort?: string | undefined;
};

export function agreementsListUrl({
  page,
  perPage,
  name,
  isArchived,
  includeAgreementIds,
  createdAt,
  ownerId,
  hasLinksOnly,
  sort,
}: AgreementsListKeyOptions): string {
  const params = new URLSearchParams();
  const includeIdsKey =
    includeAgreementIds && includeAgreementIds.length > 0
      ? includeAgreementIds.join(",")
      : undefined;
  if (includeIdsKey) {
    params.set("includeAgreementIds", includeIdsKey);
    if (isArchived) params.set("isArchived", "true");
  } else {
    appendListParams(params, { page, perPage });
    params.set("isArchived", isArchived ? "true" : "false");
    if (name) params.set("name", name);
    const dateParams = dateFilterUrlParams("agreements", createdAt ?? {});
    setDefinedParams(params, dateParams);
    if (ownerId) params.set(QUERY_KEYS.agreements.owner, ownerId);
    if (hasLinksOnly) params.set(QUERY_KEYS.agreements.hasLinks, "1");
    if (sort) params.set("sort", sort);
  }
  return `/api/v1/agreements?${params.toString()}`;
}

export type LinksListKeyOptions = {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  groupId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  /** Already serialized with `jsonStringify`/`sortingToApiParam`. */
  sort?: string | undefined;
  name?: string | undefined;
  tagIds?: string[] | undefined;
  isArchived?: boolean | undefined;
  dateFilter?: DateFilterIso | undefined;
  expiresDateFilter?: DateFilterIso | undefined;
  facetFilters?: LinkFacetFilters | undefined;
};

export function linksListUrl({
  documentId,
  dataRoomId,
  groupId,
  page,
  perPage,
  sort,
  name,
  tagIds,
  isArchived,
  dateFilter,
  expiresDateFilter,
  facetFilters,
}: LinksListKeyOptions): string {
  const params = new URLSearchParams();
  if (documentId) params.set("documentId", documentId);
  if (dataRoomId) params.set("dataRoomId", dataRoomId);
  if (groupId) params.set("groupId", groupId);
  appendListParams(params, { page, perPage, sort });
  if (name) params.set("name", name);
  appendLinkFacetFilters(params, facetFilters);
  const expiresParams = dateFilterUrlForKeys(EXPIRES_DATE_KEYS, {
    fromIso: expiresDateFilter?.fromIso,
    toIso: expiresDateFilter?.toIso,
  });
  setDefinedParams(params, expiresParams);
  for (const tagId of tagIds ?? []) params.append("tagId", tagId);
  if (isArchived !== undefined) {
    params.set("isArchived", isArchived.toString());
  }
  const dateParams = dateFilterUrlParams("links", {
    fromIso: dateFilter?.fromIso,
    toIso: dateFilter?.toIso,
  });
  setDefinedParams(params, dateParams);
  return `/api/v1/links?${params.toString()}`;
}

export type MembersListKeyOptions = {
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  user?: string | undefined;
  roles?: string[] | undefined;
  joinedAt?:
    { fromIso?: string | undefined; toIso?: string | undefined } | undefined;
};

export function membersListUrl({
  page,
  perPage,
  sort,
  user,
  roles,
  joinedAt,
}: MembersListKeyOptions): string {
  const params = new URLSearchParams();
  appendListParams(params, { page, perPage, sort });
  if (user) params.set("user", user);
  for (const role of roles ?? []) params.append("role", role);
  if (joinedAt?.fromIso) params.set(MEMBERS_JOINED_FROM_KEY, joinedAt.fromIso);
  if (joinedAt?.toIso) params.set(MEMBERS_JOINED_TO_KEY, joinedAt.toIso);
  return `/api/v1/members?${params.toString()}`;
}

export type RoomQuestionsKeyOptions = {
  sort?: string | undefined;
  askedBy?: string | undefined;
  askedViewerId?: string | undefined;
  askedUserId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  status?: string[] | undefined;
  priority?: string[] | undefined;
  assignedToId?: string[] | undefined;
  isPublished?: string[] | undefined;
  documentId?: string[] | undefined;
  folderId?: string[] | undefined;
};

export function roomQuestionsUrl(
  dataroomId: string,
  {
    sort,
    askedBy,
    askedViewerId,
    askedUserId,
    page,
    perPage,
    status,
    priority,
    assignedToId,
    isPublished,
    documentId,
    folderId,
  }: RoomQuestionsKeyOptions,
): string {
  const params = new URLSearchParams();
  if (sort) params.set("sort", sort);
  if (askedBy) params.set("askedBy", askedBy);
  if (askedViewerId) params.set("askedViewerId", askedViewerId);
  if (askedUserId) params.set("askedUserId", askedUserId);
  if (page !== undefined) params.set("page", String(page));
  if (perPage !== undefined) params.set("perPage", String(perPage));
  for (const value of status ?? []) params.append("status", value);
  for (const value of priority ?? []) params.append("priority", value);
  for (const value of assignedToId ?? []) params.append("assignedToId", value);
  for (const value of isPublished ?? []) params.append("isPublished", value);
  for (const value of documentId ?? []) params.append("documentId", value);
  for (const value of folderId ?? []) params.append("folderId", value);
  const query = params.toString();
  return `${getApiRoomQuestionsUrl("", dataroomId)}${query ? `?${query}` : ""}`;
}

export type AccessListKeyOptions = {
  page: number;
  perPage: number;
  sort?: string | undefined;
  user?: string | undefined;
  roles?: string[] | undefined;
  access?: string[] | undefined;
};

export function accessListUrl(
  dataroomId: string,
  { page, perPage, sort, user, roles, access }: AccessListKeyOptions,
): string {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("perPage", String(perPage));
  if (sort) params.set("sort", sort);
  if (user) params.set("user", user);
  for (const role of roles ?? []) params.append("role", role);
  for (const value of access ?? []) params.append("access", value);
  return `/api/v1/datarooms/${dataroomId}/access?${params.toString()}`;
}

export type NotificationsFeedKeyOptions = {
  cursor?: { createdAt: string; id: string; sig?: string | undefined } | null;
  categories?: string[] | null | undefined;
  unreadOnly?: boolean | undefined;
  since?: string | undefined;
};

export function notificationsFeedUrl({
  cursor,
  categories,
  unreadOnly,
  since,
}: NotificationsFeedKeyOptions = {}): string {
  const params = new URLSearchParams();
  params.set("limit", String(FEED_LIMIT));
  if (cursor) {
    params.set("cursorCreatedAt", cursor.createdAt);
    params.set("cursorId", cursor.id);
    if (cursor.sig) params.set("cursorSig", cursor.sig);
  }
  for (const category of categories ?? []) params.append("category", category);
  if (unreadOnly) params.set("unreadOnly", "true");
  if (since) params.set("since", since);
  return `/api/v1/notifications?${params.toString()}`;
}

// SSR seed defaults.

export function contactsDefaultUrl(): string {
  return viewersListUrl({ page: 1, perPage: 10 });
}

export function agreementsDefaultUrl(): string {
  return agreementsListUrl({ page: 1, perPage: 10, isArchived: false });
}

function linksDefaultUrl(scope: {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  fileRequestMode?: boolean | undefined;
  isDocumentLinks?: boolean | undefined;
}): string {
  return linksListUrl({
    documentId: scope.documentId,
    dataRoomId: scope.dataRoomId,
    page: 1,
    perPage: 10,
    isArchived: false,
    facetFilters: mergeLinkFacetFilters(undefined, {
      fileRequestMode: scope.fileRequestMode,
      isDocumentLinks: scope.isDocumentLinks,
    }),
  });
}

export function fileRequestsDefaultUrl(): string {
  return linksDefaultUrl({ fileRequestMode: true });
}

export function documentLinksDefaultUrl(documentId: string): string {
  return linksDefaultUrl({ documentId, isDocumentLinks: true });
}

export function dataroomGroupsUrl(dataroomId: string): string {
  const params = new URLSearchParams();
  params.append("dataRoomId", dataroomId);
  return `/api/v1/groups?${params.toString()}`;
}

export function dataroomQuestionsDefaultUrl(dataroomId: string): string {
  return roomQuestionsUrl(dataroomId, {
    sort: JSON.stringify(
      columnSortOrDefault(null, [{ id: "createdAt", desc: true }]),
    ),
    page: 1,
    perPage: 10,
  });
}

export function dataroomTasksSummaryUrl(dataroomId: string): string {
  return getApiTasksSummaryUrl(
    "",
    dataroomId,
    taskFilterToApi(DEFAULT_TASK_BOX_FILTER),
  );
}

export function dataroomAccessDefaultUrl(dataroomId: string): string {
  return accessListUrl(dataroomId, {
    page: 1,
    perPage: ACCESS_DEFAULT_PER_PAGE,
  });
}

export function dataroomLinksDefaultUrl(dataroomId: string): string {
  return linksDefaultUrl({ dataRoomId: dataroomId });
}

export function roomsListUrl(isArchived = false): string {
  return getApiRoomsUrl("", { isArchived });
}

/** useTags / tagsCatalogStore.buildKey - bare catalog URL before orgDataKey. */
export function tagsDefaultUrl(): string {
  return "/api/v1/tags";
}

export function membersDefaultUrl(): string {
  return membersListUrl({
    page: 1,
    perPage: 10,
  });
}

export function documentDetailUrl(documentId: string): string {
  return `/api/v1/documents/${documentId}/detail`;
}

export function notificationsDefaultUrl(): string {
  return notificationsFeedUrl();
}

export function notificationsUnreadUrl(): string {
  return "/api/v1/notifications/unread-count";
}

export function notificationsPreferencesUrl(): string {
  return "/api/v1/notifications/preferences";
}

export function linkDetailUrl(linkId: string): string {
  return `/api/v1/links/${linkId}/detail`;
}
