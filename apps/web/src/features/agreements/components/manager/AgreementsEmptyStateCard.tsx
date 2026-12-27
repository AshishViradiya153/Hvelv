"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Stamp } from "@hvelv/ui/components/icons";

import { ResourceEmptyStateCard } from "@/components/common/ResourceEmptyStateCard";

interface AgreementsEmptyProps {
  isArchivedView?: boolean | undefined;
  hasActiveFilters?: boolean | undefined;
  onClearFilters?: (() => void) | undefined;
  onBackToActive?: (() => void) | undefined;
  children?: React.ReactNode | undefined;
}

export function AgreementsEmptyStateCard({
  isArchivedView = false,
  hasActiveFilters = false,
  onClearFilters,
  onBackToActive,
  children,
}: AgreementsEmptyProps) {
  const { t } = useLingui();

  return (
    <ResourceEmptyStateCard
      icon={Stamp}
      isArchivedView={isArchivedView}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      onBackToActive={onBackToActive}
      backLabel={t`Back to active agreements`}
      archivedTitle={<Trans>No archived agreements</Trans>}
      archivedDescription={<Trans>Archived agreements will appear here.</Trans>}
      filteredTitle={<Trans>No agreements match your filters</Trans>}
      emptyTitle={<Trans>No agreements yet</Trans>}
      emptyDescription={
        <Trans>Upload an agreement document for your links.</Trans>
      }
    >
      {children}
    </ResourceEmptyStateCard>
  );
}
