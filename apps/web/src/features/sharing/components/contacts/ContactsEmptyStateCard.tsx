"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Users } from "@hvelv/ui/components/icons";

import { ResourceEmptyStateCard } from "@/components/common/ResourceEmptyStateCard";

interface ContactsEmptyStateCardProps {
  isArchivedView?: boolean | undefined;
  hasActiveFilters?: boolean | undefined;
  onClearFilters?: (() => void) | undefined;
  onBackToActive?: (() => void) | undefined;
  children?: React.ReactNode | undefined;
}

export function ContactsEmptyStateCard({
  isArchivedView = false,
  hasActiveFilters = false,
  onClearFilters,
  onBackToActive,
  children,
}: ContactsEmptyStateCardProps) {
  const { t } = useLingui();

  return (
    <ResourceEmptyStateCard
      icon={Users}
      isArchivedView={isArchivedView}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      onBackToActive={onBackToActive}
      backLabel={t`Back to active contacts`}
      archivedTitle={<Trans>No archived contacts</Trans>}
      archivedDescription={<Trans>Archived contacts will appear here.</Trans>}
      filteredTitle={<Trans>No contacts match your filters</Trans>}
      emptyTitle={<Trans>No contacts yet</Trans>}
      emptyDescription={
        <Trans>
          Contacts appear when viewers access your documents or datarooms.
        </Trans>
      }
    >
      {children}
    </ResourceEmptyStateCard>
  );
}
