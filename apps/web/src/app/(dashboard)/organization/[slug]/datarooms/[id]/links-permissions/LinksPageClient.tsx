"use client";

import { useParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { parseAsBoolean, useQueryState } from "nuqs";

import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";

import { ScaffoldContainer, ScaffoldSection } from "@/components/layouts";
import {
  contentFilterStringParser,
  useLinksTableData,
} from "@/features/content";
import { useShell } from "@/features/datarooms";
import {
  CreateLinkButton,
  LinksEmptyStateCard,
  LinksTable,
  useLinkPicker,
} from "@/features/links";
import { useOrg } from "@/features/organization";

export default function LinksPageClient() {
  return <LinksPageContent />;
}

function LinksPageShell({ children }: { children: React.ReactNode }) {
  return (
    <ScaffoldContainer className="flex min-h-full w-full max-w-full flex-1 flex-col p-0!">
      <ScaffoldSection isFullWidth className="flex flex-1 flex-col py-0!">
        {children}
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

function LinksPageContent() {
  const { t } = useLingui();
  const params = useParams();
  const dataroomId = String(params["id"]);
  const { dataroom, organizationSlug: shellSlug } = useShell();
  const { organizationId: shellOrganizationId } = useOrg();
  const roomId = dataroom?.id ?? dataroomId;
  const organizationId = dataroom?.organizationId ?? shellOrganizationId;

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
    emptyReason,
    linkTableFilters,
  } = useLinksTableData({
    organizationSlug: shellSlug,
    organizationId,
    dataRoomId: roomId,
    enabled: Boolean(organizationId),
  });

  const [nameFilter, setNameFilter] = useQueryState(
    "name",
    contentFilterStringParser,
  );

  const [, setIsArchivedParam] = useQueryState(
    "isArchived",
    parseAsBoolean.withOptions(NUQS_OPTIONS).withDefault(false),
  );

  const { linkPresets, agreements, tags } = useLinkPicker(
    shellSlug,
    Boolean(organizationId),
    {
      organizationId,
    },
  );

  if (!organizationId) {
    return (
      <LinksPageShell>
        <div className="text-muted-foreground p-6 text-center text-sm">
          {t`Organization not available.`}
        </div>
      </LinksPageShell>
    );
  }

  const readOnly = dataroom?.isArchived ?? false;
  const hasActiveFilters =
    Boolean(nameFilter?.trim()) || linkTableFilters.isAnyFilterActive;
  const isEmpty =
    !linksIsPending && !linksError && linksTotal === 0 && links.length === 0;

  if (isEmpty && emptyReason === "no_visible_rooms") {
    return (
      <LinksPageShell>
        <div className="text-muted-foreground flex min-h-[40vh] flex-col items-center justify-center gap-2 p-6 text-center text-sm">
          {t`You don't have access to these links.`}
        </div>
      </LinksPageShell>
    );
  }

  if (isEmpty) {
    return (
      <LinksPageShell>
        <LinksEmptyStateCard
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
              dataRoomId={roomId}
              organizationSlug={shellSlug}
              organizationId={organizationId}
              linkPresets={linkPresets}
              agreements={agreements}
              resourceName={dataroom?.name}
            />
          ) : null}
        </LinksEmptyStateCard>
      </LinksPageShell>
    );
  }

  return (
    <LinksPageShell>
      <div className="flex flex-1 flex-col">
        <LinksTable
          links={links}
          total={linksTotal}
          pageCount={linksPageCount}
          perPage={linksPerPage}
          dataRoomId={roomId}
          organizationSlug={shellSlug}
          organizationId={organizationId}
          linkPresets={linkPresets}
          agreements={agreements}
          tags={tags}
          linkTableFilters={linkTableFilters}
          resourceName={dataroom?.name}
          readOnly={readOnly}
          emptyReason={emptyReason}
          isLoading={linksIsPending}
          isFetching={linksIsFetching}
          error={linksError}
          onRetry={() => void refetchLinks()}
        />
      </div>
    </LinksPageShell>
  );
}
