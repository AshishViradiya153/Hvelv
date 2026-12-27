"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
} from "@/components/layouts";
import {
  contentFilterStringParser,
  useContactsListParams,
  useDateFilter,
  useListValueFilter,
  useResetPageBeyondCount,
  useServedPage,
  useVerifiedFilter,
  type ContactsListTab,
} from "@/features/content";
import { useOrgIdentity } from "@/features/organization";
import { useViewers } from "@/features/sharing/hooks/access/useViewers";
import { useTagFilterNavigation } from "@/features/tags";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { withTabHref } from "@/lib/utils/routes/tabHref";

import { ContactsEmptyStateCard } from "./ContactsEmptyStateCard";
import { ViewersTable } from "./ViewersTable";

export function ContactsClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  return <ContactsContent organizationSlug={organizationSlug} />;
}

function ContactsContent({ organizationSlug }: { organizationSlug: string }) {
  const { t } = useLingui();
  const queryString = useSearchQueryString();
  const { organization, organizationId } = useOrgIdentity();
  const {
    activeTab,
    setActiveTab,
    isArchived,
    page,
    setPage,
    perPage,
    sort,
    nameSearch,
  } = useContactsListParams();
  const { selectedTagIds: tagIds, clearTagFilter } = useTagFilterNavigation();
  const [, setNameFilter] = useQueryState("name", contentFilterStringParser);
  const lastActivityFilter = useDateFilter("viewers");
  const verifiedFilter = useVerifiedFilter("viewers");
  const downloadedFilter = useListValueFilter(
    QUERY_KEYS.viewers.downloaded,
    "viewers",
  );
  const invitedFilter = useListValueFilter(
    QUERY_KEYS.viewers.invited,
    "viewers",
  );
  const internalFilter = useListValueFilter(
    QUERY_KEYS.viewers.internal,
    "viewers",
  );
  const roomFilter = useListValueFilter(QUERY_KEYS.viewers.room, "viewers");

  const {
    viewers,
    isPending: rawIsPending,
    isFetching,
    total,
    pageCount,
    servedPage,
    isPlaceholderData,
    error: viewersError,
    refetch: refetchViewers,
  } = useViewers({
    organizationSlug,
    organizationId,
    isArchived,
    page,
    perPage,
    sort,
    search: nameSearch,
    tagIds,
    dateFilter: lastActivityFilter.dateFilter,
    verifiedOnly: verifiedFilter.isActive,
    downloadedOnly: downloadedFilter.isActive,
    invited:
      invitedFilter.value === "yes" || invitedFilter.value === "no"
        ? invitedFilter.value
        : undefined,
    internal:
      internalFilter.value === "yes" || internalFilter.value === "no"
        ? internalFilter.value
        : undefined,
    roomId: roomFilter.value,
  });

  // The page the server served, not the one that was asked for: the offset
  // window is shared, so a page past it does not exist.
  useServedPage(servedPage, page, setPage, isPlaceholderData);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: !rawIsPending,
  });

  const navigationItems = useMemo(() => {
    const buildTabHref = (tab: ContactsListTab) =>
      withTabHref(
        `/organization/${organizationSlug}/contacts`,
        queryString,
        tab,
        { resetPage: true },
      );
    return [
      {
        label: t`Active`,
        href: buildTabHref("active"),
        active: activeTab === "active",
      },
      {
        label: t`Archived`,
        href: buildTabHref("archived"),
        active: activeTab === "archived",
      },
    ];
  }, [organizationSlug, activeTab, queryString, t]);

  const hasActiveFilters =
    Boolean(nameSearch?.trim()) ||
    tagIds.length > 0 ||
    lastActivityFilter.isActive ||
    verifiedFilter.isActive ||
    downloadedFilter.isActive ||
    invitedFilter.isActive ||
    internalFilter.isActive ||
    roomFilter.isActive;

  const clearFilters = useCallback(() => {
    lastActivityFilter.clearDateFilter();
    verifiedFilter.clear();
    downloadedFilter.clear();
    invitedFilter.clear();
    internalFilter.clear();
    roomFilter.clear();
    clearTagFilter();
    void setNameFilter(null);
  }, [
    lastActivityFilter,
    verifiedFilter,
    downloadedFilter,
    invitedFilter,
    internalFilter,
    roomFilter,
    clearTagFilter,
    setNameFilter,
  ]);

  const isPending = Boolean(rawIsPending);

  // A failed read is not an empty contact list.
  const isEmpty =
    !isPending && !viewersError && total === 0 && viewers.length === 0;
  const emptyState = isEmpty ? (
    <ContactsEmptyStateCard
      isArchivedView={isArchived}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={clearFilters}
      onBackToActive={() => {
        void setActiveTab("active");
      }}
    />
  ) : undefined;

  return (
    <PageLayout
      title={t`Contacts`}
      subtitle={t`Organization's contacts or viewers`}
      scaffoldSectionClassName="h-full w-full pt-2 pb-0"
      size="full"
      navigationItems={navigationItems}
    >
      <ScaffoldContainer
        size="full"
        className="flex min-h-full w-full flex-1 flex-col"
      >
        <ScaffoldSection isFullWidth className="flex flex-1 flex-col py-0!">
          <ViewersTable
            viewers={viewers}
            total={total}
            pageCount={pageCount}
            organizationSlug={organizationSlug}
            organizationId={organization?.id ?? ""}
            organizationName={organization?.name ?? organizationSlug}
            isArchived={isArchived}
            lastActivityFilter={lastActivityFilter}
            verifiedFilter={verifiedFilter}
            downloadedFilter={downloadedFilter}
            invitedFilter={invitedFilter}
            internalFilter={internalFilter}
            roomFilter={roomFilter}
            isLoading={isPending && viewers.length === 0}
            isFetching={isFetching}
            error={viewersError}
            onRetry={() => void refetchViewers()}
            emptyState={emptyState}
          />
        </ScaffoldSection>
      </ScaffoldContainer>
    </PageLayout>
  );
}
