import type { QueryKey } from "@tanstack/react-query";

import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

type UrlScope = {
  path: string;
  organizationId: string | null;
  slug: string | null;
  params: string;
};

/** Pagination/sort change the page, not which rows are valid. */
const PAGING_KEYS = new Set<string>([
  "organizationId",
  "slug",
  "sort",
  "per_page",
  "pageSize",
  "cursor",
  "after",
  "before",
]);

for (const group of Object.values(QUERY_KEYS)) {
  for (const key of ["page", "perPage", "sort"] as const) {
    const value = (group as Record<string, unknown>)[key];
    if (typeof value === "string") PAGING_KEYS.add(value);
  }
}

function isPagingKey(key: string): boolean {
  return (
    PAGING_KEYS.has(key) || /(?:Page|PerPage|Sort|Cursor|Vc)(?:_|$)/.test(key)
  );
}

function scopeOf(url: string, ignoreKeys?: ReadonlySet<string>): UrlScope {
  const queryIndex = url.indexOf("?");
  const path = queryIndex === -1 ? url : url.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : url.slice(queryIndex + 1);
  const params = new URLSearchParams(query);
  const scoped = new URLSearchParams();
  const entries = [...params.entries()]
    .filter(([key]) => !isPagingKey(key) && !ignoreKeys?.has(key))
    .sort(([a, av], [b, bv]) =>
      a === b ? av.localeCompare(bv) : a.localeCompare(b),
    );
  for (const [key, value] of entries) scoped.append(key, value);
  return {
    path,
    organizationId: params.get("organizationId"),
    slug: params.get("slug"),
    params: scoped.toString(),
  };
}

export function queryScopeKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const scope = scopeOf(url);
  return JSON.stringify([
    scope.path,
    scope.organizationId,
    scope.slug,
    scope.params,
  ]);
}

function previousUrl(queryKey: QueryKey | undefined): string | null {
  const first = queryKey?.[0];
  return typeof first === "string" ? first : null;
}

function sameOrganization(a: UrlScope, b: UrlScope): boolean {
  if (a.organizationId && b.organizationId) {
    return a.organizationId === b.organizationId;
  }
  // Exactly one side carries an id: identity evidence differs, so never
  // reuse previous data across the boundary (slug equality alone could
  // hold another workspace's rows as placeholder).
  if (a.organizationId || b.organizationId) return false;
  if (!a.slug && !b.slug) {
    return false;
  }
  return a.slug === b.slug;
}

function keepPreviousScopedData<TData>(
  currentUrl: string | null,
  ignoreKeys?: ReadonlySet<string>,
) {
  const current = currentUrl ? scopeOf(currentUrl, ignoreKeys) : null;
  return (
    previousData: TData | undefined,
    previousQuery?: { queryKey: QueryKey },
  ): TData | undefined => {
    if (!current) return undefined;
    const previous = previousUrl(previousQuery?.queryKey);
    if (!previous) return undefined;
    const scope = scopeOf(previous, ignoreKeys);
    return scope.path === current.path &&
      scope.params === current.params &&
      sameOrganization(scope, current)
      ? previousData
      : undefined;
  };
}

export function keepPreviousData<TData>(currentUrl: string | null) {
  return keepPreviousScopedData<TData>(currentUrl);
}

/** Path-embedded resource ids (room URLs) carry no org params: path + non-paging params are identity. */
export function keepPreviousDataForPath<TData>(currentUrl: string | null) {
  const current = currentUrl ? scopeOf(currentUrl) : null;
  return (
    previousData: TData | undefined,
    previousQuery?: { queryKey: QueryKey },
  ): TData | undefined => {
    if (!current) return undefined;
    const previous = previousUrl(previousQuery?.queryKey);
    if (!previous) return undefined;
    const scope = scopeOf(previous);
    if (scope.path !== current.path || scope.params !== current.params) {
      return undefined;
    }
    // Path identity normally suffices, but when both URLs carry org
    // identity it must also agree — never flash another org's rows.
    if (
      scope.organizationId &&
      current.organizationId &&
      scope.organizationId !== current.organizationId
    ) {
      return undefined;
    }
    if (scope.slug && current.slug && scope.slug !== current.slug) {
      return undefined;
    }
    return previousData;
  };
}

const TREE_BADGE_KEYS = new Set(["tagId"]);

export function keepPreviousTreeData<TData>(currentUrl: string | null) {
  return keepPreviousScopedData<TData>(currentUrl, TREE_BADGE_KEYS);
}
