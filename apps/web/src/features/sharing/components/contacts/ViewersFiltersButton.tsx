"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { FilterPopoverButton } from "@/components/common/filterPopoverButton";
import { FilterPopoverMenuItem } from "@/components/common/filterPopoverMenu";
import {
  SelectFilterPanel,
  type DateFilterController,
  type ListValueFilter,
  type VerifiedFilter,
} from "@/features/content";
import type { Room } from "@/features/datarooms";

const PANEL_DATE = "date";
const PANEL_INVITED = "invited";
const PANEL_INTERNAL = "internal";
const PANEL_ROOM = "room";

type ViewersFiltersButtonProps = {
  dateFilter: DateFilterController;
  verifiedFilter: VerifiedFilter;
  downloadedFilter: ListValueFilter;
  invitedFilter: ListValueFilter;
  internalFilter: ListValueFilter;
  roomFilter: ListValueFilter;
  datarooms: Room[];
  onClearAll: () => void;
  disabled?: boolean | undefined;
};

export function ViewersFiltersButton({
  dateFilter,
  verifiedFilter,
  downloadedFilter,
  invitedFilter,
  internalFilter,
  roomFilter,
  datarooms,
  onClearAll,
  disabled = false,
}: ViewersFiltersButtonProps) {
  const { t } = useLingui();

  const isFilterActive =
    dateFilter.isActive ||
    verifiedFilter.isActive ||
    downloadedFilter.isActive ||
    invitedFilter.isActive ||
    internalFilter.isActive ||
    roomFilter.isActive;

  const invitedOptions = useMemo(
    () => [
      { id: "yes", name: t`Invited` },
      { id: "no", name: t`Not invited` },
    ],
    [t],
  );

  const internalOptions = useMemo(
    () => [
      { id: "yes", name: t`Internal` },
      { id: "no", name: t`External` },
    ],
    [t],
  );

  const roomOptions = useMemo(
    () => datarooms.map((room) => ({ id: room.id, name: room.name })),
    [datarooms],
  );

  return (
    <FilterPopoverButton
      label={t`Filter contacts`}
      isFilterActive={isFilterActive}
      disabled={disabled}
      dateFilter={dateFilter}
      datePanelKey={PANEL_DATE}
      onClearAll={onClearAll}
      renderItems={({ openPanel, close }) => (
        <>
          <FilterPopoverMenuItem
            selected={verifiedFilter.isActive}
            toggle

            onClick={() => {
              verifiedFilter.toggle();
              close();
            }}
          >
            {t`Verified viewer`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={dateFilter.isActive}
            onClick={() => openPanel(PANEL_DATE)}
          >
            {t`Date`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={downloadedFilter.isActive}
            toggle

            onClick={() => {
              downloadedFilter.set(downloadedFilter.isActive ? null : "1");
              close();
            }}
          >
            {t`Has downloaded`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={invitedFilter.isActive}
            onClick={() => openPanel(PANEL_INVITED)}
          >
            {t`Invited`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={internalFilter.isActive}
            onClick={() => openPanel(PANEL_INTERNAL)}
          >
            {t`Internal`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={roomFilter.isActive}
            onClick={() => openPanel(PANEL_ROOM)}
          >
            {t`Visited data room`}
          </FilterPopoverMenuItem>
        </>
      )}
      renderPanel={({ panel, close }) => {
        if (panel === PANEL_INVITED)
          return (
            <SelectFilterPanel
              options={invitedOptions}
              selectedId={invitedFilter.value}
              onSelect={(id: string) => {
                invitedFilter.set(id === invitedFilter.value ? null : id);
                close();
              }}
              searchPlaceholder={t`Search…`}
              emptyLabel={t`No options found.`}
            />
          );
        if (panel === PANEL_INTERNAL)
          return (
            <SelectFilterPanel
              options={internalOptions}
              selectedId={internalFilter.value}
              onSelect={(id: string) => {
                internalFilter.set(id === internalFilter.value ? null : id);
                close();
              }}
              searchPlaceholder={t`Search…`}
              emptyLabel={t`No options found.`}
            />
          );
        if (panel === PANEL_ROOM)
          return (
            <SelectFilterPanel
              options={roomOptions}
              selectedId={roomFilter.value}
              onSelect={(id: string) => {
                roomFilter.set(id === roomFilter.value ? null : id);
                close();
              }}
              searchPlaceholder={t`Search data rooms…`}
              emptyLabel={t`No data rooms found.`}
            />
          );
        return null;
      }}
    />
  );
}
