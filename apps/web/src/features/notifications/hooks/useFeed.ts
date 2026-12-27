"use client";

import * as React from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { isInvalidCursorError } from "@/features/content";
import { notificationsPageResponseSchema } from "@/features/notifications/shared/notificationPage";
import { fetcherSchema } from "@/lib/fetcher";
import { notificationsFeedUrl } from "@/lib/query/keys";
import { disabledQueryKey } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

import {
  categoryKeyOf,
  type Notification,
  type NotificationCursor,
  type NotificationItemCategory,
  type NotificationsPage,
} from "./useNotifications";

export type FeedFilter = "all" | "unread";

interface FeedOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  filter: FeedFilter;
  categories?: NotificationItemCategory[] | null | undefined;
  enabled: boolean;
}

type FeedData = InfiniteData<NotificationsPage, NotificationCursor | null>;

const EMPTY_PAGES: Notification[][] = [];
const MAX_REPLAY_PAGES = 10;

function feedUrl(
  cursor: NotificationCursor | null,
  unreadOnly: boolean,
  categoryKey: string,
): string {
  return notificationsFeedUrl({
    cursor,
    categories: categoryKey ? categoryKey.split(",") : [],
    unreadOnly,
  });
}

export function useFeed({
  organizationSlug,
  organizationId,
  filter,
  categories,
  enabled,
}: FeedOptions) {
  const queryClient = useQueryClient();
  const resolvedIdentity = useOrgQueryIdentity({
    organizationSlug,
    organizationId,
  });
  const identityReady = Boolean(
    resolvedIdentity.organizationSlug || resolvedIdentity.organizationId,
  );
  const queryEnabled = enabled && identityReady;
  const categoryKey = categoryKeyOf(categories);
  const unreadOnly = filter === "unread";

  const queryKey = React.useMemo(() => {
    if (!resolvedIdentity.organizationSlug && !resolvedIdentity.organizationId)
      return null;
    return orgDataKey(
      feedUrl(null, unreadOnly, categoryKey),
      resolvedIdentity.organizationSlug,
      resolvedIdentity.organizationId,
    );
  }, [
    resolvedIdentity.organizationSlug,
    resolvedIdentity.organizationId,
    unreadOnly,
    categoryKey,
  ]);

  const query = useInfiniteQuery<
    NotificationsPage,
    Error,
    FeedData,
    readonly string[],
    NotificationCursor | null
  >({
    queryKey: queryKey
      ? ([queryKey] as const)
      : disabledQueryKey("notifications-feed"),
    // Filters live in the key URL, so the fetcher reads them from the key.
    queryFn: ({ pageParam, signal, queryKey: key }) => {
      const raw = Array.isArray(key) ? String(key[0] ?? "") : "";
      const params = new URLSearchParams(raw.split("?")[1] ?? "");
      return fetcherSchema(
        feedUrl(
          pageParam,
          params.get("unreadOnly") === "true",
          params.getAll("category").join(","),
        ),
        notificationsPageResponseSchema,
        { signal },
      );
    },
    initialPageParam: null as NotificationCursor | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: queryEnabled && queryKey !== null,
    // An infinite-query refetch walks every loaded page. Poll only while the
    // first page is all we hold; deeper feeds reconcile via `since` on
    // focus/online instead of refetching pages 2..n every minute.
    refetchInterval: (query) =>
      (query.state.data?.pages.length ?? 0) > 1 ? false : 60_000,
  });

  const pageRows = React.useMemo(
    () => query.data?.pages.map((page) => page.rows) ?? EMPTY_PAGES,
    [query.data],
  );

  /** Drop deeper pages; the cached first page stays visible (mutations). */
  const reset = React.useCallback(() => {
    if (!queryKey) return;
    queryClient.setQueryData<FeedData>([queryKey], (old) =>
      old && old.pages.length > 1
        ? {
            ...old,
            pages: old.pages.slice(0, 1),
            pageParams: old.pageParams.slice(0, 1),
          }
        : old,
    );
  }, [queryKey, queryClient]);

  const reconcileInFlightRef = React.useRef(false);

  /** Replay rows newer than the cache; merge by id. */
  const reconcile = React.useCallback(async () => {
    if (!queryKey || !queryEnabled || reconcileInFlightRef.current) return;
    const latest = query.data?.pages[0]?.rows[0]?.createdAt;
    if (!latest) return;
    reconcileInFlightRef.current = true;
    const since = new Date(latest).toISOString();
    try {
      const categories = categoryKey ? categoryKey.split(",") : [];
      const first = await fetcherSchema(
        notificationsFeedUrl({ since, categories, unreadOnly }),
        notificationsPageResponseSchema,
      );
      const replayed = [first];
      let cursor = first.nextCursor;
      const cachedIds = new Set(
        query.data?.pages[0]?.rows.map((row) => row.id) ?? [],
      );
      let reachedCache =
        cursor === null || first.rows.some((row) => cachedIds.has(row.id));
      while (cursor && !reachedCache && replayed.length < MAX_REPLAY_PAGES) {
        const page = await fetcherSchema(
          feedUrl(cursor, unreadOnly, categoryKey),
          notificationsPageResponseSchema,
        );
        replayed.push(page);
        cursor = page.nextCursor;
        reachedCache =
          cursor === null || page.rows.some((row) => cachedIds.has(row.id));
      }
      const replayRows = replayed.flatMap((page) => page.rows);
      if (replayRows.length === 0) return;
      queryClient.setQueryData<FeedData>([queryKey], (old) => {
        if (!old) return old;
        const seen = new Set<string>();
        const rows = [...replayRows, ...(old.pages[0]?.rows ?? [])].filter(
          (row) => {
            if (seen.has(row.id)) return false;
            seen.add(row.id);
            return true;
          },
        );
        const caughtUp =
          reachedCache ||
          replayRows.some((row) =>
            old.pages[0]?.rows.some((cached) => cached.id === row.id),
          );
        return {
          pages: [
            {
              rows,
              nextCursor: caughtUp
                ? (old.pages[0]?.nextCursor ?? null)
                : (cursor ?? null),
            },
            ...(caughtUp ? old.pages.slice(1) : []),
          ],
          pageParams: [
            old.pageParams[0] ?? null,
            ...(caughtUp ? old.pageParams.slice(1) : []),
          ],
        };
      });
    } catch {
      // Polling remains the fallback; a failed replay never breaks the feed.
    } finally {
      reconcileInFlightRef.current = false;
    }
  }, [
    queryClient,
    queryKey,
    queryEnabled,
    query.data,
    categoryKey,
    unreadOnly,
  ]);

  React.useEffect(() => {
    const onActive = () => {
      if (document.visibilityState === "visible") void reconcile();
    };
    document.addEventListener("visibilitychange", onActive);
    window.addEventListener("online", onActive);
    return () => {
      document.removeEventListener("visibilitychange", onActive);
      window.removeEventListener("online", onActive);
    };
  }, [reconcile]);

  // Stale cursor (anchor row deleted): reset to the cached first page.
  const recoveredErrorRef = React.useRef<unknown>(null);
  React.useEffect(() => {
    if (!query.error || recoveredErrorRef.current === query.error) return;
    if (!isInvalidCursorError(query.error)) return;
    recoveredErrorRef.current = query.error;
    reset();
    if (queryKey) {
      void queryClient.refetchQueries({ queryKey: [queryKey] });
    }
  }, [query.error, reset, queryClient, queryKey]);

  const items = React.useMemo(() => {
    const seen = new Set<string>();
    const rows: Notification[] = [];
    for (const page of pageRows) {
      for (const row of page) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        rows.push(row);
      }
    }
    return rows;
  }, [pageRows]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const loadMore = React.useCallback(() => {
    if (!hasNextPage || isFetchingNextPage) return;
    void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const lastPage =
    query.data && query.data.pages.length > 0
      ? query.data.pages[query.data.pages.length - 1]
      : undefined;

  return {
    items,
    loadMore,
    nextCursor: lastPage?.nextCursor ?? null,
    reset,
    isPending:
      enabled && identityReady && (query.isPending || query.data === undefined),
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}
