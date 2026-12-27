"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
} from "@/components/layouts";
import { UploadAgreementPdf } from "@/features/agreements/components/manager/dialogs/UploadAgreementPdf";
import { useAdvancedGate } from "@/features/billing";
import {
  agreementsTabParser,
  contentFilterStringParser,
  useAgreementsFilters,
  useAgreementsTableData,
} from "@/features/content";
import { useMemberOptions, useOrgIdentity } from "@/features/organization";

import { AgreementsEmptyStateCard } from "./AgreementsEmptyStateCard";
import { AgreementsTable } from "./AgreementsTable";
import { ArchivedAgreementsTable } from "./ArchivedAgreementsTable";

export function AgreementsClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  return <AgreementsContent organizationSlug={organizationSlug} />;
}

function AgreementsContent({ organizationSlug }: { organizationSlug: string }) {
  const { t } = useLingui();
  const { organizationId } = useOrgIdentity();
  const [activeTab, setActiveTab] = useQueryState("tab", agreementsTabParser);
  const isActiveTab = activeTab === "active";
  const ndaGate = useAdvancedGate(organizationSlug, "oneClickNda");
  const { members } = useMemberOptions({
    organizationSlug,
    organizationId,
    all: true,
  });
  const filters = useAgreementsFilters(members);
  const [nameFilter, setNameFilter] = useQueryState(
    "name",
    contentFilterStringParser,
  );

  const activeRows = useAgreementsTableData(
    organizationSlug,
    "active",
    isActiveTab,
    organizationId,
  );
  const archivedRows = useAgreementsTableData(
    organizationSlug,
    "archived",
    !isActiveTab,
    organizationId,
  );

  const rows = isActiveTab ? activeRows : archivedRows;

  const navigationItems = useMemo(
    () => [
      {
        label: t`Active`,
        href: `/organization/${organizationSlug}/agreements?tab=active`,
        active: isActiveTab,
      },
      {
        label: t`Archived`,
        href: `/organization/${organizationSlug}/agreements?tab=archived`,
        active: !isActiveTab,
      },
    ],
    [organizationSlug, isActiveTab, t],
  );

  const hasActiveFilters =
    Boolean(nameFilter?.trim()) || filters.items.length > 0;

  const clearFilters = useCallback(() => {
    filters.clearAll();
    void setNameFilter(null);
  }, [filters, setNameFilter]);

  const isEmpty =
    !rows.isPending &&
    !rows.error &&
    rows.total === 0 &&
    rows.agreements.length === 0;

  return (
    <PageLayout
      title={t`Agreements`}
      subtitle={t`Upload an agreement and attach it to links`}
      scaffoldSectionClassName="h-full w-full pt-2 pb-0"
      size="full"
      primaryActions={
        isActiveTab && !isEmpty ? (
          <div className="flex items-center gap-2">
            <UploadAgreementPdf
              organizationSlug={organizationSlug}
              ndaGate={ndaGate}
            />
          </div>
        ) : undefined
      }
      navigationItems={navigationItems}
    >
      <ScaffoldContainer
        size="full"
        className="flex min-h-full w-full flex-1 flex-col"
      >
        <ScaffoldSection isFullWidth className="flex flex-1 flex-col py-0!">
          {isEmpty ? (
            <AgreementsEmptyStateCard
              isArchivedView={!isActiveTab}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearFilters}
              onBackToActive={() => {
                void setActiveTab("active");
              }}
            >
              {isActiveTab && !hasActiveFilters ? (
                <UploadAgreementPdf
                  organizationSlug={organizationSlug}
                  ndaGate={ndaGate}
                />
              ) : null}
            </AgreementsEmptyStateCard>
          ) : !organizationId ? null : isActiveTab ? (
            <AgreementsTable
              agreements={activeRows.agreements}
              total={activeRows.total}
              pageCount={activeRows.pageCount}
              perPage={activeRows.perPage}
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              onMutate={activeRows.refetch}
              error={activeRows.error}
              onRetry={() => void activeRows.refetch()}
              ndaGate={ndaGate}
              isLoading={
                activeRows.isPending && activeRows.agreements.length === 0
              }
            />
          ) : (
            <ArchivedAgreementsTable
              agreements={archivedRows.agreements}
              total={archivedRows.total}
              pageCount={archivedRows.pageCount}
              perPage={archivedRows.perPage}
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              onMutate={archivedRows.refetch}
              error={archivedRows.error}
              onRetry={() => void archivedRows.refetch()}
              isLoading={
                archivedRows.isPending && archivedRows.agreements.length === 0
              }
            />
          )}
        </ScaffoldSection>
      </ScaffoldContainer>
      {ndaGate.LimitDialog}
    </PageLayout>
  );
}
