"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { FilterPopoverButton } from "@/components/common/filterPopoverButton";
import { FilterPopoverMenuItem } from "@/components/common/filterPopoverMenu";
import {
  SelectFilterPanel,
  type DateFilterController,
  type ListValueFilter,
} from "@/features/content";
import { memberLabel, type MemberOption } from "@/features/organization";
import type { TagOption } from "@/features/tags";

const PANEL_CREATED = "created";
const PANEL_OWNER = "owner";
const PANEL_TAG = "tag";

export function DataroomsFiltersButton({
  created,
  owner,
  members,
  tags,
  selectedTagIds,
  onTagToggle,
  onClearAll,
  filterLabel,
}: {
  created: DateFilterController;
  owner?: ListValueFilter | undefined;
  members?: MemberOption[] | undefined;
  tags: TagOption[];
  selectedTagIds: string[];
  onTagToggle: (tagId: string) => void;
  onClearAll: () => void;
  filterLabel?: string | undefined;
}) {
  // Guarded once; call sites read ownerFacet and skip the assertion dance.
  const ownerFacet = owner && members ? owner : null;
  const { t } = useLingui();

  const isFilterActive =
    created.isActive || (owner?.isActive ?? false) || selectedTagIds.length > 0;

  const memberOptions = useMemo(
    () =>
      (members ?? []).map((member) => ({
        id: member.id,
        name: memberLabel(member),
      })),
    [members],
  );

  const tagOptions = useMemo(
    () =>
      tags.map((tag) => ({
        id: tag.id,
        name: tag.name,
        color: tag.color,
      })),
    [tags],
  );

  return (
    <FilterPopoverButton
      label={filterLabel ?? t`Filter data rooms`}
      isFilterActive={isFilterActive}
      dateFilter={created}
      datePanelKey={PANEL_CREATED}
      onClearAll={onClearAll}
      renderItems={({ openPanel }) => (
        <>
          <FilterPopoverMenuItem
            selected={created.isActive}
            onClick={() => openPanel(PANEL_CREATED)}
          >
            {t`Created`}
          </FilterPopoverMenuItem>
          {ownerFacet ? (
            <FilterPopoverMenuItem
              selected={ownerFacet.isActive}
              onClick={() => openPanel(PANEL_OWNER)}
            >
              {t`Created by`}
            </FilterPopoverMenuItem>
          ) : null}
          <FilterPopoverMenuItem
            selected={selectedTagIds.length > 0}
            onClick={() => openPanel(PANEL_TAG)}
          >
            {t`Tag`}
          </FilterPopoverMenuItem>
        </>
      )}
      renderPanel={({ panel, close }) => {
        if (panel === PANEL_OWNER && ownerFacet)
          return (
            <SelectFilterPanel
              options={memberOptions}
              selectedId={ownerFacet.value}
              onSelect={(id: string) => {
                ownerFacet.set(id === ownerFacet.value ? null : id);
                close();
              }}
              searchPlaceholder={t`Search people…`}
              emptyLabel={t`No members found.`}
            />
          );
        if (panel === PANEL_TAG)
          return (
            <SelectFilterPanel
              multiple
              options={tagOptions}
              selectedIds={selectedTagIds}
              onToggle={onTagToggle}
              searchPlaceholder={t`Search tags…`}
              emptyLabel={t`No tags found.`}
              showColorDot
            />
          );
        return null;
      }}
    />
  );
}
