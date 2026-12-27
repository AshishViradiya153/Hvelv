"use client";

import * as React from "react";
import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { AlertCircle, Bell as BellIcon } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { Spinner } from "@hvelv/ui/components/spinner";

import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";

import { groupByDay, type DayGroupId } from "../../groups";
import type { FeedFilter } from "../../hooks/useFeed";
import type {
  Notification,
  NotificationCursor,
  NotificationItemCategory,
} from "../../hooks/useNotifications";
import { EmptyState } from "../EmptyState";
import { Row } from "../Row";

function dayGroupLabel(id: DayGroupId): ReactNode {
  switch (id) {
    case "today":
      return <Trans>Today</Trans>;
    case "yesterday":
      return <Trans>Yesterday</Trans>;
    case "thisWeek":
      return <Trans>This week</Trans>;
    case "lastWeek":
      return <Trans>Last week</Trans>;
    case "earlier":
    default:
      return <Trans>Earlier</Trans>;
  }
}

interface FeedListProps {
  /** "page" renders one bordered card (the full-page table layout);
   * "default" is the compact bell-popover stack of day cards. */
  variant?: "default" | "page" | undefined;
  items: Notification[];
  isPending: boolean;
  isFetching: boolean;
  error: unknown;
  nextCursor: NotificationCursor | null;
  loadMore: () => void;
  filter: FeedFilter;
  categories: NotificationItemCategory[];
  organizationSlug?: string | null | undefined;
  onOpen: (row: Notification) => void;
  onDelete: (row: Notification) => void;
  onMarkRead: (row: Notification) => void;
  onMarkUnread: (row: Notification) => void;
  onRetry: () => void;
}

/** Shared row rendering, empty states, and scroll pagination. */
export function FeedList({
  variant = "default",
  items,
  isPending,
  isFetching,
  error,
  nextCursor,
  loadMore,
  filter,
  categories,
  organizationSlug,
  onOpen,
  onDelete,
  onMarkRead,
  onMarkUnread,
  onRetry,
}: FeedListProps) {
  const timeZone = useResolvedTimezone();
  const dayGroups = React.useMemo(
    () => groupByDay(items, new Date(), timeZone),
    [items, timeZone],
  );

  // Sentinel at the end of the list pulls the next page into view.
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const node = sentinelRef.current;
    // On fetch error the sentinel stays visible; retrying here would loop
    // against the failing endpoint. The Retry button owns recovery.
    if (!node || !nextCursor || isFetching || error) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "160px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [nextCursor, isFetching, loadMore, items.length, error]);

  const isPage = variant === "page";
  // On the page the empty/error body lives inside the list card, mirroring
  // the table empty state on Agreements/Contacts.
  const pageCard = (content: ReactNode) =>
    isPage ? (
      <div className="border-border overflow-hidden rounded-lg border">
        {content}
      </div>
    ) : (
      content
    );

  if (error && items.length === 0) {
    return pageCard(
      <EmptyState
        icon={AlertCircle}
        title={<Trans>Couldn&apos;t load notifications</Trans>}
        description={<Trans>Check your connection and try again.</Trans>}
      >
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          text={<Trans>Retry</Trans>}
        />
      </EmptyState>,
    );
  }

  if (items.length === 0 && !isPending) {
    return pageCard(
      <EmptyState
        icon={BellIcon}
        title={
          categories.length > 0 ? (
            <Trans>No notifications in this category</Trans>
          ) : filter === "unread" ? (
            <Trans>No unread notifications</Trans>
          ) : (
            <Trans>No notifications</Trans>
          )
        }
        description={<Trans>You&apos;re all caught up.</Trans>}
      />,
    );
  }

  const showSkeletonRows = items.length === 0 && isPending;

  return (
    <div
      className={
        isPage
          ? "border-border flex min-h-0 flex-col overflow-hidden rounded-lg border"
          : "flex min-h-0 flex-col gap-2 pb-3"
      }
      aria-busy={showSkeletonRows || undefined}
    >
      {showSkeletonRows ? (
        <section className={`flex flex-col ${isPage ? "" : "gap-1.5"}`}>
          <div className={isPage ? undefined : "px-2 py-0.5"}>
            <p
              className={
                isPage
                  ? "text-muted-foreground border-border bg-muted/30 border-b px-3 py-1.5 text-xs font-medium"
                  : "text-muted-foreground text-xs font-medium"
              }
            >
              {dayGroupLabel("today")}
            </p>
          </div>
          <div
            className={
              isPage
                ? undefined
                : "border-border overflow-hidden rounded-lg border"
            }
          >
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className={`border-border flex items-center gap-2.5 border-b last:border-b-0 ${isPage ? "px-3 py-2.5" : "px-2 py-2"}`}
              >
                <Skeleton className="size-6.5 shrink-0 rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-2/5 rounded" />
                  <Skeleton className="h-3 w-3/5 rounded" />
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {dayGroups.map((group, groupIndex) => (
        <section
          key={group.id}
          className={`flex flex-col ${isPage ? "" : "gap-1.5"}`}
        >
          <p
            className={
              isPage
                ? `text-muted-foreground border-border bg-muted/30 px-3 py-1.5 text-xs font-medium ${groupIndex > 0 ? "border-t border-b" : "border-b"}`
                : "text-muted-foreground px-2 py-0.5 text-xs font-medium"
            }
          >
            {dayGroupLabel(group.id)}
          </p>
          <div
            className={
              isPage
                ? undefined
                : "border-border overflow-hidden rounded-lg border"
            }
          >
            {group.items.map((row) => (
              <Row
                key={row.id}
                row={row}
                variant={variant}
                organizationSlug={organizationSlug}
                onOpen={onOpen}
                onDelete={onDelete}
                onMarkRead={onMarkRead}
                onMarkUnread={onMarkUnread}
              />
            ))}
          </div>
        </section>
      ))}
      {error ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-2 text-xs">
          <span>
            <Trans>Couldn&apos;t load more notifications.</Trans>
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={onRetry}
            text={<Trans>Retry</Trans>}
          />
        </div>
      ) : null}
      <div ref={sentinelRef} aria-hidden className="h-px" />
      {isFetching && !showSkeletonRows ? (
        <div className="flex justify-center py-2">
          <Spinner className="text-muted-foreground size-4" />
        </div>
      ) : null}
    </div>
  );
}
