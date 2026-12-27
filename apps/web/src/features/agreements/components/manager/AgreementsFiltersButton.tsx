"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { FilterPopoverButton } from "@/components/common/filterPopoverButton";
import { FilterPopoverMenuItem } from "@/components/common/filterPopoverMenu";
import { SelectFilterPanel, type AgreementsFilters } from "@/features/content";
import { memberLabel, type MemberOption } from "@/features/organization";

const PANEL_DATE = "date";
const PANEL_CREATED_BY = "createdBy";

export function AgreementsFiltersButton({
  filters,
  members,
}: {
  filters: AgreementsFilters;
  members: MemberOption[];
}) {
  const { t } = useLingui();
  const { createdDate, owner, hasLinks, clearAll } = filters;

  const isFilterActive =
    createdDate.isActive || owner.isActive || hasLinks.isActive;

  const memberOptions = useMemo(
    () =>
      members.map((member) => ({
        id: member.id,
        name: memberLabel(member),
      })),
    [members],
  );

  return (
    <FilterPopoverButton
      label={t`Filter agreements`}
      isFilterActive={isFilterActive}
      dateFilter={createdDate}
      datePanelKey={PANEL_DATE}
      onClearAll={clearAll}
      renderItems={({ openPanel, close }) => (
        <>
          <FilterPopoverMenuItem
            selected={createdDate.isActive}
            onClick={() => openPanel(PANEL_DATE)}
          >
            {t`Date`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={owner.isActive}
            onClick={() => openPanel(PANEL_CREATED_BY)}
          >
            {t`Created by`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={hasLinks.isActive}
            toggle

            onClick={() => {
              hasLinks.toggle();
              close();
            }}
          >
            {t`Has links`}
          </FilterPopoverMenuItem>
        </>
      )}
      renderPanel={({ panel, close }) =>
        panel === PANEL_CREATED_BY ? (
          <SelectFilterPanel
            options={memberOptions}
            selectedId={owner.value}
            onSelect={(id: string) => {
              owner.set(id === owner.value ? null : id);
              close();
            }}
            searchPlaceholder={t`Search people…`}
            emptyLabel={t`No members found.`}
          />
        ) : null
      }
    />
  );
}
