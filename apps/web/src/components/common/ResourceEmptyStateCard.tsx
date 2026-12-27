"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Archive, ArchiveRestore } from "@hvelv/ui/components/icons";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";

type Icon = React.ComponentType<{
  className?: string | undefined;
  size?: number | undefined;
}>;

interface ResourceEmptyStateCardProps {
  icon: Icon;
  isArchivedView?: boolean | undefined;
  hasActiveFilters?: boolean | undefined;
  onClearFilters?: (() => void) | undefined;
  onBackToActive?: (() => void) | undefined;
  backLabel: string;
  archivedTitle: React.ReactNode;
  archivedDescription: React.ReactNode;
  filteredTitle: React.ReactNode;
  emptyTitle: React.ReactNode;
  emptyDescription: React.ReactNode;
  children?: React.ReactNode | undefined;
}

export function ResourceEmptyStateCard({
  icon,
  isArchivedView = false,
  hasActiveFilters = false,
  onClearFilters,
  onBackToActive,
  backLabel,
  archivedTitle,
  archivedDescription,
  filteredTitle,
  emptyTitle,
  emptyDescription,
  children,
}: ResourceEmptyStateCardProps) {
  const { t } = useLingui();

  if (isArchivedView) {
    return (
      <EmptyStateCard
        icon={Archive}
        title={archivedTitle}
        description={archivedDescription}
      >
        {onBackToActive ? (
          <Button
            variant="outline"
            size="sm"
            text={backLabel}
            icon={<ArchiveRestore className="h-4 w-4" />}
            onClick={onBackToActive}
          />
        ) : null}
      </EmptyStateCard>
    );
  }

  if (hasActiveFilters) {
    return (
      <EmptyStateCard
        icon={icon}
        title={filteredTitle}
        description={<Trans>Try adjusting your search or filters.</Trans>}
      >
        {onClearFilters ? (
          <Button
            variant="outline"
            size="sm"
            text={t`Clear filters`}
            onClick={onClearFilters}
          />
        ) : null}
      </EmptyStateCard>
    );
  }

  return (
    <EmptyStateCard
      icon={icon}
      title={emptyTitle}
      description={emptyDescription}
    >
      {children}
    </EmptyStateCard>
  );
}
