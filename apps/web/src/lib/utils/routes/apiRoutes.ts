export function getApiRoomsUrl(
  _slug: string,
  options?: { isArchived?: boolean | undefined },
): string {
  const base = `/api/v1/datarooms`;
  if (options?.isArchived) {
    return `${base}?isArchived=true`;
  }
  return base;
}

export function getApiRoomContentUrl(
  _slug: string,
  dataroomId: string,
  queryParams?: Record<string, string>,
): string {
  // listRoomContentV1 is mounted at /documents; /content was removed in v1.
  const baseUrl = `/api/v1/datarooms/${dataroomId}/documents`;
  if (queryParams && Object.keys(queryParams).length > 0) {
    const params = new URLSearchParams(queryParams);
    return `${baseUrl}?${params.toString()}`;
  }
  return baseUrl;
}

function appendDataroomActiveFilter(
  params: URLSearchParams,
  deletedView?: boolean,
): void {
  if (deletedView) {
    params.set("activeFilter", "deleted");
  }
}

function appendTagIdsParam(
  params: URLSearchParams,
  tagIds?: readonly unknown[],
): void {
  const ids = (tagIds ?? []).flatMap((id) => {
    const trimmed = typeof id === "string" ? id.trim() : "";
    return trimmed ? [trimmed] : [];
  });
  if (ids.length > 0) {
    params.set("tagId", ids.join(","));
  }
}

interface TreeParamsInput {
  activeFilter?: string | undefined;
  deletedView?: boolean | undefined;
  tagIds?: readonly unknown[] | undefined;
  excludeFolderIds?: string[] | undefined;
}

function appendTreeParams(
  params: URLSearchParams,
  { activeFilter, deletedView, tagIds, excludeFolderIds }: TreeParamsInput,
): void {
  if (activeFilter !== undefined) {
    params.set("activeFilter", activeFilter);
  } else if (deletedView) {
    params.set("activeFilter", "deleted");
  }
  appendTagIdsParam(params, tagIds);
  if (excludeFolderIds && excludeFolderIds.length > 0) {
    params.set("excludeFolderIds", excludeFolderIds.join(","));
  }
}

export function apiRoomTreeRootUrl(
  _slug: string,
  dataroomId: string,
  deletedView?: boolean,
  tagIds?: string[],
  excludeFolderIds?: string[],
): string {
  const base = `/api/v1/datarooms/${dataroomId}/nodes/tree`;
  const params = new URLSearchParams();
  appendTreeParams(params, { deletedView, tagIds, excludeFolderIds });
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function apiRoomFolderBreadcrumbUrl(
  _slug: string,
  dataroomId: string,
  folderId: string,
  deletedView?: boolean,
): string {
  const params = new URLSearchParams();
  params.set("folderId", folderId);
  appendDataroomActiveFilter(params, deletedView);
  return `/api/v1/datarooms/${dataroomId}/nodes/breadcrumb?${params.toString()}`;
}

export function apiRoomFolderChildrenUrl(
  _slug: string,
  dataroomId: string,
  parentId: string | null,
  deletedView?: boolean,
  tagIds?: string[],
  excludeFolderIds?: string[],
): string {
  const base = `/api/v1/datarooms/${dataroomId}/nodes/tree`;
  const params = new URLSearchParams();
  if (parentId !== null && parentId !== "") {
    params.set("parentId", parentId);
  }
  appendTreeParams(params, { deletedView, tagIds, excludeFolderIds });
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function apiRoomNodesAllUrl(
  _slug: string,
  dataroomId: string,
  excludeFolderIds?: string[],
): string {
  const base = `/api/v1/datarooms/${dataroomId}/nodes/tree`;
  const params = new URLSearchParams();
  params.set("all", "1");
  appendTreeParams(params, { excludeFolderIds });
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function apiOrgTreeRootUrl(
  _slug: string,
  activeFilter: string,
  tagIds?: string[],
  excludeFolderIds?: string[],
): string {
  const params = new URLSearchParams();
  appendTreeParams(params, { activeFilter, tagIds, excludeFolderIds });
  return `/api/v1/folders/tree?${params.toString()}`;
}

export function apiOrgFolderChildrenUrl(
  _slug: string,
  activeFilter: string,
  parentId: string | null,
  tagIds?: string[],
  excludeFolderIds?: string[],
): string {
  const params = new URLSearchParams();
  params.set("activeFilter", activeFilter);
  if (parentId !== null && parentId !== "") {
    params.set("parentId", parentId);
  }
  appendTreeParams(params, { tagIds, excludeFolderIds });
  return `/api/v1/folders/tree?${params.toString()}`;
}

export function apiOrgNodesAllUrl(
  _slug: string,
  activeFilter: string,
  excludeFolderIds?: string[],
): string {
  const params = new URLSearchParams({ activeFilter });
  appendTreeParams(params, { excludeFolderIds });
  return `/api/v1/folders/tree?all=1&${params.toString()}`;
}

export function apiOrgNodesCountUrl(_slug?: string): string {
  return `/api/v1/nodes/count`;
}

export function apiPersonalContentUrl(query: Record<string, string>): string {
  const params = new URLSearchParams(query);
  params.set("space", "personal");
  return `/api/v1/content?${params.toString()}`;
}

export function apiPersonalTreeRootUrl(
  activeFilter: string,
  excludeFolderIds?: string[],
  tagIds?: string[],
): string {
  const params = new URLSearchParams({ activeFilter, space: "personal" });
  appendTreeParams(params, { excludeFolderIds });
  appendTagIdsParam(params, tagIds);
  return `/api/v1/folders/tree?${params.toString()}`;
}

export function apiPersonalChildrenUrl(
  activeFilter: string,
  parentId: string | null,
  tagIds?: string[],
  excludeFolderIds?: string[],
): string {
  const params = new URLSearchParams({ activeFilter, space: "personal" });
  if (parentId) params.set("parentId", parentId);
  appendTreeParams(params, { tagIds, excludeFolderIds });
  return `/api/v1/folders/tree?${params.toString()}`;
}

export function personalBreadcrumbUrl(
  filter: string,
  folderId: string,
): string {
  const params = new URLSearchParams({
    filter,
    folderId,
    space: "personal",
  });
  return `/api/v1/nodes/breadcrumb?${params.toString()}`;
}

export function apiOrgNodesBreadcrumbUrl(
  _slug: string,
  filter: string,
  folderId: string,
): string {
  const params = new URLSearchParams();
  params.set("filter", filter);
  params.set("folderId", folderId);
  return `/api/v1/nodes/breadcrumb?${params.toString()}`;
}

/** Batched workbench tab labels, keyed by `targetKey` on the response. */
export function apiWorkbenchLabelsUrl(input: {
  dataroomId?: string | undefined;
  documentIds?: readonly string[] | undefined;
  folderIds?: readonly string[] | undefined;
  linkIds?: readonly string[] | undefined;
}): string {
  const params = new URLSearchParams();
  if (input.dataroomId) params.set("dataroomId", input.dataroomId);
  if (input.documentIds?.length) {
    params.set("documentIds", input.documentIds.join(","));
  }
  if (input.folderIds?.length) {
    params.set("folderIds", input.folderIds.join(","));
  }
  if (input.linkIds?.length) params.set("linkIds", input.linkIds.join(","));
  return `/api/v1/workbench/labels?${params.toString()}`;
}

export function getApiRoomAnalyticsUrl(
  _slug: string,
  dataroomId: string,
  endpoint: string,
  queryParams?: Record<string, string>,
): string {
  // Visit-docs lives outside the analytics segment in v1.
  const baseUrl = endpoint.startsWith("visits/")
    ? `/api/v1/datarooms/${dataroomId}/${endpoint}`
    : `/api/v1/datarooms/${dataroomId}/analytics/${endpoint}`;
  if (queryParams && Object.keys(queryParams).length > 0) {
    const params = new URLSearchParams(queryParams);
    return `${baseUrl}?${params.toString()}`;
  }
  return baseUrl;
}

export function getApiRoomAuditLogsUrl(
  _slug: string,
  dataroomId: string,
  queryParams?: Record<string, string>,
): string {
  const baseUrl = `/api/internal/datarooms/${dataroomId}/audit-logs`;
  if (queryParams && Object.keys(queryParams).length > 0) {
    const params = new URLSearchParams(queryParams);
    return `${baseUrl}?${params.toString()}`;
  }
  return baseUrl;
}

export function getApiRoomQuestionsUrl(
  _slug: string,
  dataroomId: string,
  questionId?: string,
): string {
  const baseUrl = `/api/v1/datarooms/${dataroomId}/questions`;
  return questionId ? `${baseUrl}/${questionId}` : baseUrl;
}

export function getApiTasksUrl(
  _slug: string,
  dataroomId: string,
  queryParams?: Record<string, string | undefined>,
): string {
  const baseUrl = `/api/v1/datarooms/${dataroomId}/tasks`;
  if (!queryParams) return baseUrl;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    if (value !== undefined && value !== "") {
      params.set(key, value);
    }
  }

  const query = params.toString();
  return query ? `${baseUrl}?${query}` : baseUrl;
}

export function getApiTasksSummaryUrl(
  slug: string,
  dataroomId: string,
  filter?: string,
  attention?: string,
): string {
  return getApiTasksUrl(slug, dataroomId, {
    view: "summary",
    filter,
    attention,
  });
}

export function getApiTasksListUrl(
  slug: string,
  dataroomId: string,
  queryParams: Record<string, string | undefined>,
): string {
  return getApiTasksUrl(slug, dataroomId, {
    list: "1",
    ...queryParams,
  });
}

export function getApiTaskSubtasksUrl(
  _slug: string,
  dataroomId: string,
  parentItemId: string,
  includeArchived = false,
): string {
  const params = new URLSearchParams();
  params.set("parentItemId", parentItemId);
  if (includeArchived) params.set("includeArchived", "1");
  return `/api/v1/datarooms/${dataroomId}/tasks/subtasks?${params.toString()}`;
}

export function getApiTaskCommentsUrl(
  _slug: string,
  dataroomId: string,
  itemId: string,
): string {
  const params = new URLSearchParams();
  params.set("itemId", itemId);
  return `/api/v1/datarooms/${dataroomId}/tasks/comments?${params.toString()}`;
}

export function apiRoomBulkDownloadUrl(
  _slug: string,
  dataroomId: string,
): string {
  return `/api/internal/datarooms/${dataroomId}/bulk-download`;
}

export function getApiFolderDownloadUrl(
  _slug: string,
  dataroomId: string,
  folderId: string,
): string {
  return `/api/internal/datarooms/${dataroomId}/folders/${folderId}/download`;
}

export function getApiRoomIndexFileUrl(
  _slug: string,
  dataroomId: string,
): string {
  return `/api/internal/datarooms/${dataroomId}/index-file`;
}

export function apiRoomLinkPermsUrl(
  _slug: string,
  dataroomId: string,
  linkId: string,
): string {
  return `/api/v1/datarooms/${dataroomId}/links/${linkId}/permissions`;
}
