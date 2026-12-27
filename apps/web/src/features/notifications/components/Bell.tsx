"use client";

import * as React from "react";
import Link from "next/link";
import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Bell as BellIcon, Settings } from "@hvelv/ui/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { useActiveOrganization } from "@/features/organization";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

import type { FeedFilter } from "../hooks/useFeed";
import { useNotificationCenter } from "../hooks/useNotificationCenter";
import type {
  Notification,
  NotificationItemCategory,
} from "../hooks/useNotifications";
import { UNREAD_MAX } from "../limits";
import { bellCenterFlags } from "./bellCenterFlags";
import { DeleteAllButton } from "./feed/DeleteAllButton";
import { FeedList } from "./feed/FeedList";
import { MarkAllReadButton } from "./feed/MarkAllReadButton";
import { NotificationFilters } from "./feed/NotificationFilters";
import { PreferencesPanel } from "./preferences/PreferencesPanel";

type View = "feed" | "prefs";

export function Bell() {
  const { t } = useLingui();
  const { activeOrganization } = useActiveOrganization();
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: activeOrganization?.slug,
    organizationId: activeOrganization?.id,
  });
  const [open, setOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<FeedFilter>("all");
  const [categories, setCategories] = React.useState<
    NotificationItemCategory[]
  >([]);
  const [view, setView] = React.useState<View>("feed");

  const toggleCategory = React.useCallback((next: NotificationItemCategory) => {
    setCategories((prev) =>
      prev.includes(next)
        ? prev.filter((item) => item !== next)
        : [...prev, next],
    );
  }, []);

  const center = useNotificationCenter({
    organizationSlug,
    organizationId,
    filter,
    categories,
    ...bellCenterFlags(open, view),
  });
  const {
    items,
    unread,
    unseen,
    unreadError,
    markAllFeedSeen,
    openRow: openCenterRow,
  } = center;

  React.useEffect(() => {
    if (open && view === "feed") markAllFeedSeen();
  }, [markAllFeedSeen, open, view]);

  const unreadUnavailable = Boolean(unreadError);
  // Bulk actions only touch the active category chips; scope availability to
  // the loaded feed instead of the org-wide unread count when narrowed.
  const hasCategoryScope = categories.length > 0;
  const scopedUnread = items.filter((row) => row.readAt === null).length;
  const canMark = hasCategoryScope ? scopedUnread > 0 : unread > 0;
  const canDelete = hasCategoryScope
    ? items.length > 0
    : items.length > 0 || unread > 0;

  const openRow = React.useCallback(
    (row: Notification, href?: string | undefined) => {
      setOpen(false);
      openCenterRow(row, href);
    },
    [openCenterRow],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <span className="relative inline-flex">
              <Button
                variant="ghost"
                size="icon"
                icon={<BellIcon />}
                aria-label={
                  unreadUnavailable
                    ? t`Notifications, unread count unavailable`
                    : unseen > 0
                      ? unseen >= UNREAD_MAX
                        ? t`Notifications, ${UNREAD_MAX} or more new`
                        : t`Notifications, ${unseen} new`
                      : t`Notifications`
                }
              />
              {unseen > 0 || unreadUnavailable ? (
                <span
                  aria-hidden
                  className={cn(
                    "ring-background pointer-events-none absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs leading-none font-semibold text-white ring-2",
                    unreadUnavailable ? "bg-muted-foreground" : "bg-primary",
                  )}
                >
                  {!unreadUnavailable
                    ? unseen >= UNREAD_MAX
                      ? `${UNREAD_MAX}+`
                      : unseen
                    : null}
                </span>
              ) : null}
            </span>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="right" align="center">
          <Trans>Notifications</Trans>
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={4}
        className="w-110 p-0"
        onInteractOutside={(event) => {
          const target = event.target;
          if (
            target instanceof Element &&
            target.closest("[data-notification-filter]")
          ) {
            event.preventDefault();
          }
        }}
      >
        <div className="flex flex-col gap-2 px-3 pt-3 pb-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">
              {view === "feed" ? (
                <>
                  <Trans>Notifications</Trans>
                  {unreadUnavailable ? (
                    <span className="text-muted-foreground text-xs font-normal">
                      {" · "}
                      <Trans>Unread count unavailable</Trans>
                    </span>
                  ) : unread > 0 ? (
                    <span className="text-muted-foreground text-xs font-normal">
                      {" · "}
                      {unread >= UNREAD_MAX ? (
                        <Trans>{UNREAD_MAX}+ unread</Trans>
                      ) : (
                        <Plural
                          value={unread}
                          one="# unread"
                          other="# unread"
                        />
                      )}
                    </span>
                  ) : null}
                </>
              ) : (
                <Trans>Preferences</Trans>
              )}
            </p>
            <div className="flex shrink-0 items-center gap-1">
              {view === "feed" ? (
                <>
                  <MarkAllReadButton
                    canMark={canMark}
                    onMarkAll={center.markAllRead}
                    disabled={center.isBulkPending}
                  />
                  <DeleteAllButton
                    canDelete={canDelete}
                    categories={categories}
                    onDelete={center.deleteAll}
                    disabled={center.isBulkPending}
                  />
                </>
              ) : null}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={
                      view === "feed"
                        ? t`Switch to Preferences`
                        : t`Switch to Notifications`
                    }
                    onClick={() => setView(view === "feed" ? "prefs" : "feed")}
                    icon={<Settings />}
                  />
                </TooltipTrigger>
                <TooltipContent side="right" align="center">
                  {view === "feed" ? (
                    <Trans>Switch to Preferences</Trans>
                  ) : (
                    <Trans>Switch to Notifications</Trans>
                  )}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
          {view === "feed" && (
            <NotificationFilters
              filter={filter}
              onFilterChange={setFilter}
              categories={categories}
              onCategoryToggle={toggleCategory}
              onCategoriesClear={() => setCategories([])}
            />
          )}
          <div key={view} className="h-115 min-h-0 overflow-y-auto">
            {view === "feed" ? (
              <div className="min-h-0 pb-3">
                <FeedList
                  items={center.items}
                  isPending={center.isPending}
                  isFetching={center.isFetching}
                  error={center.error}
                  nextCursor={center.nextCursor}
                  loadMore={center.loadMore}
                  filter={filter}
                  categories={categories}
                  organizationSlug={organizationSlug}
                  onOpen={openRow}
                  onDelete={center.deleteNotification}
                  onMarkRead={center.markRead}
                  onMarkUnread={center.markUnread}
                  onRetry={() => center.refetch()}
                />
              </div>
            ) : (
              <div className="min-h-0 pb-3">
                <PreferencesPanel
                  organizationSlug={organizationSlug}
                  organizationId={organizationId}
                  enabled={open}
                />
              </div>
            )}
          </div>
          {organizationSlug ? (
            <div className="border-border border-t pt-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-full px-2 text-xs"
                asChild
              >
                <Link
                  href={`/organization/${organizationSlug}/notifications`}
                  onClick={() => setOpen(false)}
                >
                  <Trans>View all notifications</Trans>
                </Link>
              </Button>
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
