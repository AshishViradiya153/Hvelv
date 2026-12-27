"use client";

import * as React from "react";

import { invalidateOrgNotifications } from "@/lib/query/invalidation";

import { useFeed, type FeedFilter } from "./useFeed";
import type { NotificationItemCategory } from "./useNotifications";
import { useThreadActions } from "./useThreadActions";
import { useUnread } from "./useUnread";

interface NotificationCenterOptions {
  organizationSlug?: string | null | undefined;
  organizationId?: string | null | undefined;
  filter: FeedFilter;
  categories: NotificationItemCategory[] | null;
  enabled: boolean;
  unreadEnabled?: boolean | undefined;
}

/** Shared feed pagination, mutations, and unread badge for bell and page. */
export function useNotificationCenter({
  organizationSlug,
  organizationId,
  filter,
  categories,
  enabled,
  unreadEnabled = enabled,
}: NotificationCenterOptions) {
  const feed = useFeed({
    organizationSlug: organizationSlug ?? undefined,
    organizationId: organizationId ?? undefined,
    filter,
    categories,
    enabled,
  });
  const {
    unread,
    unseen,
    error: unreadError,
  } = useUnread({
    organizationSlug: organizationSlug ?? undefined,
    organizationId: organizationId ?? undefined,
    enabled: unreadEnabled,
  });

  const { reset: resetFeed } = feed;
  const refresh = React.useCallback(() => {
    // Reset to page one; refetch alone leaves stale rows in older pages.
    resetFeed();
    const scope = organizationSlug ?? organizationId ?? null;
    if (scope) void invalidateOrgNotifications(scope);
  }, [resetFeed, organizationSlug, organizationId]);

  const actions = useThreadActions({
    organizationId,
    onDone: refresh,
  });
  const {
    removeRow: deleteNotification,
    deleteAll: deleteAllAction,
    markAllRead: markAllReadAction,
    markAllFeedSeen: markAllFeedSeenAction,
  } = actions;
  const categoryKeys =
    categories && categories.length > 0 ? categories : undefined;

  // Stable wrappers: effects may depend on them without re-firing each render.
  const deleteAll = React.useCallback(
    () => deleteAllAction(categoryKeys),
    [deleteAllAction, categoryKeys],
  );
  const markAllRead = React.useCallback(
    () => markAllReadAction(categoryKeys),
    [markAllReadAction, categoryKeys],
  );
  const markAllFeedSeen = React.useCallback(
    () => markAllFeedSeenAction(categoryKeys),
    [markAllFeedSeenAction, categoryKeys],
  );

  return {
    items: feed.items,
    loadMore: feed.loadMore,
    nextCursor: feed.nextCursor,
    isPending: feed.isPending,
    isFetching: feed.isFetching,
    error: feed.error,
    refetch: feed.refetch,
    unread,
    unseen,
    unreadError,
    openRow: actions.openRow,
    deleteNotification,
    markRead: actions.markRead,
    markUnread: actions.markUnread,
    deleteAll,
    markAllRead,
    markAllFeedSeen,
    isBulkPending: actions.isBulkPending,
  };
}
