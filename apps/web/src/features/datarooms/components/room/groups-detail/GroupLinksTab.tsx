"use client";

import { parseAsBoolean, useQueryState } from "nuqs";

import {
  contentFilterStringParser,
  NUQS_OPTIONS,
  useAgreementsPicker,
  useLinksTableData,
} from "@/features/content";
import { useShell } from "@/features/datarooms/components/room/shell/ShellContext";
import {
  CreateLinkButton,
  LinksEmptyStateCard,
  LinksTable,
  useLinkPresets,
} from "@/features/links";
import { useTags } from "@/features/tags";

interface GroupLinksTabProps {
  groupId: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  readOnly?: boolean | undefined;
}

export function GroupLinksTab({
  groupId,
  dataRoomId,
  organizationSlug,
  organizationId,
  readOnly: readOnlyProp = false,
}: GroupLinksTabProps) {
  const { dataroom } = useShell();

  const {
    links,
    total: linksTotal,
    pageCount: linksPageCount,
    perPage: linksPerPage,
    isPending: linksIsPending,
    isFetching: linksIsFetching,
    error: linksError,
    refetch: refetchLinks,
    isArchived,
    linkTableFilters,
  } = useLinksTableData({
    organizationSlug,
    organizationId,
    dataRoomId,
    groupId,
    enabled: true,
  });

  const [nameFilter, setNameFilter] = useQueryState(
    "name",
    contentFilterStringParser,
  );

  const [, setIsArchivedParam] = useQueryState(
    "isArchived",
    parseAsBoolean.withOptions(NUQS_OPTIONS).withDefault(false),
  );

  const { linkPresets } = useLinkPresets({
    organizationSlug,
    organizationId,
    enabled: true,
  });

  const { agreements } = useAgreementsPicker(
    organizationSlug,
    true,
    organizationId,
  );

  const { tags } = useTags({
    organizationSlug,
    organizationId,
    enabled: true,
  });

  const readOnly = (dataroom?.isArchived ?? false) || readOnlyProp;
  const hasActiveFilters =
    Boolean(nameFilter?.trim()) || linkTableFilters.isAnyFilterActive;
  const isEmpty =
    !linksIsPending && !linksError && linksTotal === 0 && links.length === 0;

  if (isEmpty) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <LinksEmptyStateCard
          groupId={groupId}
          isArchivedView={isArchived}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={() => {
            linkTableFilters.clearAllFilters();
            void setNameFilter(null);
          }}
          onBackToActive={() => {
            void setIsArchivedParam(false);
          }}
        >
          {!readOnly && !isArchived && !hasActiveFilters ? (
            <CreateLinkButton
              dataRoomId={dataRoomId}
              groupId={groupId}
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              linkPresets={linkPresets}
              agreements={agreements}
              resourceName={dataroom?.name}
            />
          ) : null}
        </LinksEmptyStateCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <LinksTable
        links={links}
        total={linksTotal}
        pageCount={linksPageCount}
        perPage={linksPerPage}
        dataRoomId={dataRoomId}
        groupId={groupId}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        linkPresets={linkPresets}
        agreements={agreements}
        tags={tags}
        linkTableFilters={linkTableFilters}
        resourceName={dataroom?.name}
        readOnly={readOnly}
        isLoading={linksIsPending && links.length === 0}
        isFetching={linksIsFetching}
        error={linksError}
        onRetry={() => void refetchLinks()}
      />
    </div>
  );
}
