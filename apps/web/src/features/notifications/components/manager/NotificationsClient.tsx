"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { parseAsArrayOf, parseAsStringEnum, useQueryState } from "nuqs";

import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { Bell as BellIcon, Settings } from "@hvelv/ui/components/icons";

import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
} from "@/components/layouts";
import { useOrgIdentity } from "@/features/organization";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";

import { CATEGORY_ORDER, categoryLabel } from "../../categories";
import { useNotificationCenter } from "../../hooks/useNotificationCenter";
import type { NotificationItemCategory } from "../../hooks/useNotifications";
import { UNREAD_MAX } from "../../limits";
import { DeleteAllButton } from "../feed/DeleteAllButton";
import { FeedList } from "../feed/FeedList";
import { MarkAllReadButton } from "../feed/MarkAllReadButton";
import { NotificationFilters } from "../feed/NotificationFilters";
import { PreferencesPanel } from "../preferences/PreferencesPanel";

const viewParser = parseAsStringEnum(["notifications", "preferences"])
  .withOptions({ ...NUQS_OPTIONS, shallow: true })
  .withDefault("notifications");

const filterParser = parseAsStringEnum(["all", "unread"])
  .withOptions({ ...NUQS_OPTIONS, shallow: true })
  .withDefault("all");

const categoryParser = parseAsArrayOf(parseAsStringEnum([...CATEGORY_ORDER]))
  .withOptions({ ...NUQS_OPTIONS, shallow: true })
  .withDefault([]);

export function NotificationsClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  return (
    <Suspense fallback={null}>
      <NotificationsContent organizationSlug={organizationSlug} />
    </Suspense>
  );
}

function NotificationsContent({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useLingui();
  const { organizationId } = useOrgIdentity();
  const queryString = useSearchQueryString();
  const [view] = useQueryState("view", viewParser);
  const [filter, setFilter] = useQueryState("filter", filterParser);
  const [categories, setCategories] = useQueryState("category", categoryParser);

  const isPreferences = view === "preferences";

  const toggleCategory = (next: NotificationItemCategory) => {
    void setCategories((prev) =>
      prev.includes(next)
        ? prev.filter((item) => item !== next)
        : [...prev, next],
    );
  };

  const center = useNotificationCenter({
    organizationSlug,
    organizationId,
    filter,
    categories,
    enabled: !isPreferences,
    unreadEnabled: true,
  });

  const { markAllFeedSeen } = center;
  useEffect(() => {
    if (!isPreferences) markAllFeedSeen();
  }, [isPreferences, markAllFeedSeen]);

  // Bulk actions only touch the active category chips; scope availability to
  // the loaded feed instead of the org-wide unread count when narrowed.
  const hasCategoryScope = categories.length > 0;
  const scopedUnread = center.items.filter((row) => row.readAt === null).length;
  const canMark = hasCategoryScope ? scopedUnread > 0 : center.unread > 0;
  const canDelete = hasCategoryScope
    ? center.items.length > 0
    : center.items.length > 0 || center.unread > 0;

  const navigationItems = useMemo(() => {
    const buildViewHref = (nextView: "notifications" | "preferences") => {
      const params = new URLSearchParams(queryString);
      params.set("view", nextView);
      const query = params.toString();
      return `/organization/${organizationSlug}/notifications${query ? `?${query}` : ""}`;
    };
    return [
      {
        id: "notifications",
        label: t`Notifications`,
        icon: <BellIcon className="h-4 w-4" />,
        href: buildViewHref("notifications"),
        active: !isPreferences,
        badge: center.unreadError
          ? "?"
          : center.unread > 0
            ? center.unread >= UNREAD_MAX
              ? `${UNREAD_MAX}+`
              : String(center.unread)
            : undefined,
      },
      {
        id: "preferences",
        label: t`Preferences`,
        icon: <Settings className="h-4 w-4" />,
        href: buildViewHref("preferences"),
        active: isPreferences,
      },
    ];
  }, [
    organizationSlug,
    isPreferences,
    center.unread,
    center.unreadError,
    queryString,
    t,
  ]);

  // Category selections surface as removable chips below the list card,
  // matching the active-filters bar on Agreements/Contacts.
  const filterItems = useMemo(
    () =>
      categories.map((category) => ({
        id: category,
        label: categoryLabel(category),
        onRemove: () =>
          void setCategories((prev) =>
            prev.filter((item) => item !== category),
          ),
      })),
    [categories, setCategories],
  );

  return (
    <PageLayout
      title={t`Notifications`}
      subtitle={t`Every view, task, and update in one place`}
      scaffoldSectionClassName="h-full w-full pt-2 pb-0"
      size="full"
      navigationItems={navigationItems}
    >
      <ScaffoldContainer
        size="full"
        className="flex min-h-full w-full flex-1 flex-col"
      >
        <ScaffoldSection isFullWidth className="flex flex-1 flex-col py-0!">
          {isPreferences ? (
            <div className="pb-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <TableSectionHeader
                  icon={Settings}
                  title={t`Preferences`}
                  className="mb-0"
                />
              </div>
              <div className="w-full">
                <PreferencesPanel
                  organizationSlug={organizationSlug}
                  organizationId={organizationId}
                  enabled={isPreferences}
                />
              </div>
            </div>
          ) : (
            <div className="pb-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <TableSectionHeader
                  icon={BellIcon}
                  title={t`Notifications`}
                  className="mb-0"
                />
                <div className="flex shrink-0 items-center gap-1">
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
                </div>
              </div>
              <div className="flex flex-col gap-2.5">
                <NotificationFilters
                  filter={filter}
                  onFilterChange={(next) => void setFilter(next)}
                  categories={categories}
                  onCategoryToggle={toggleCategory}
                  onCategoriesClear={() => void setCategories([])}
                />
                <FeedList
                  variant="page"
                  items={center.items}
                  isPending={center.isPending}
                  isFetching={center.isFetching}
                  error={center.error}
                  nextCursor={center.nextCursor}
                  loadMore={center.loadMore}
                  filter={filter}
                  categories={categories}
                  organizationSlug={organizationSlug}
                  onOpen={center.openRow}
                  onDelete={center.deleteNotification}
                  onMarkRead={center.markRead}
                  onMarkUnread={center.markUnread}
                  onRetry={() => center.refetch()}
                />
              </div>
              <TableActiveFiltersBar
                items={filterItems}
                onClearAll={() => void setCategories([])}
                stackAboveActionBar={false}
              />
            </div>
          )}
        </ScaffoldSection>
      </ScaffoldContainer>
    </PageLayout>
  );
}
