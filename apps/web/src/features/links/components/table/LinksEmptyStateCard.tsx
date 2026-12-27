"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Link2 } from "@hvelv/ui/components/icons";

import { ResourceEmptyStateCard } from "@/components/common/ResourceEmptyStateCard";

interface LinksEmptyStateCardProps {
  groupId?: string | undefined;
  isArchivedView?: boolean | undefined;
  hasActiveFilters?: boolean | undefined;
  onClearFilters?: (() => void) | undefined;
  onBackToActive?: (() => void) | undefined;
  children?: React.ReactNode | undefined;
}

export function LinksEmptyStateCard({
  groupId,
  isArchivedView = false,
  hasActiveFilters = false,
  onClearFilters,
  onBackToActive,
  children,
}: LinksEmptyStateCardProps) {
  const { t } = useLingui();

  return (
    <ResourceEmptyStateCard
      icon={Link2}
      isArchivedView={isArchivedView}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      onBackToActive={onBackToActive}
      backLabel={t`Back to active links`}
      archivedTitle={<Trans>No archived links</Trans>}
      archivedDescription={<Trans>Archived links will appear here.</Trans>}
      filteredTitle={<Trans>No links match your filters</Trans>}
      emptyTitle={<Trans>No links yet</Trans>}
      emptyDescription={
        groupId ? (
          <Trans>
            Create a group link to share this dataroom with viewers in this
            group.
          </Trans>
        ) : (
          <Trans>
            Create links to share this dataroom with viewers and track
            engagement.
          </Trans>
        )
      }
    >
      {children}
    </ResourceEmptyStateCard>
  );
}
