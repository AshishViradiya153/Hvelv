"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Folder } from "@hvelv/ui/components/icons";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";

import { CreateRoomButton } from "../../CreateRoomButton";

export interface RoomsEmptyStateProps {
  title: string;
  description: string;
  hasAnyDatarooms: boolean;
  isArchivedTab: boolean;
  organizationSlug: string;
  clearFilters: Array<"tags" | "search">;
  onClearTags: () => void;
  onClearSearch: () => void;
}

export function RoomsEmptyState({
  title,
  description,
  hasAnyDatarooms,
  isArchivedTab,
  organizationSlug,
  clearFilters,
  onClearTags,
  onClearSearch,
}: RoomsEmptyStateProps) {
  const { t } = useLingui();

  return (
    <EmptyStateCard icon={Folder} title={title} description={description}>
      {!hasAnyDatarooms && !isArchivedTab ? (
        <CreateRoomButton organizationSlug={organizationSlug} />
      ) : clearFilters.length > 0 ? (
        <>
          {clearFilters.includes("tags") ? (
            <Button
              variant="outline"
              size="sm"
              text={t`Clear tag filter`}
              onClick={onClearTags}
            />
          ) : null}
          {clearFilters.includes("search") ? (
            <Button
              variant="outline"
              size="sm"
              text={t`Clear search`}
              onClick={onClearSearch}
            />
          ) : null}
        </>
      ) : null}
    </EmptyStateCard>
  );
}
