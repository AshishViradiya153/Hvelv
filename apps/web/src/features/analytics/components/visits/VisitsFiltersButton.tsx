"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { FilterPopoverButton } from "@/components/common/filterPopoverButton";
import { FilterPopoverMenuItem } from "@/components/common/filterPopoverMenu";
import {
  SelectFilterPanel,
  type DateFilterController,
  type ListValueFilter,
  type VerifiedFilter,
} from "@/features/content";
import type { SingleSelectFilter } from "@/lib/filters/singleSelectFilter";

const PANEL_DATAROOM = "dataroom";

type VisitsFiltersButtonProps = {
  dateFilter: DateFilterController;
  verifiedFilter: VerifiedFilter;
  downloadedFilter: ListValueFilter;
  agreementFilter: ListValueFilter;
  internalFilter: ListValueFilter;
  dataroom?: SingleSelectFilter | undefined;
  onClearAll: () => void;
};

export function VisitsFiltersButton({
  dateFilter,
  verifiedFilter,
  downloadedFilter,
  agreementFilter,
  internalFilter,
  dataroom,
  onClearAll,
}: VisitsFiltersButtonProps) {
  const { t } = useLingui();

  const isFilterActive = Boolean(
    dateFilter.isActive ||
    verifiedFilter.isActive ||
    downloadedFilter.isActive ||
    agreementFilter.isActive ||
    internalFilter.isActive ||
    (dataroom?.enabled && dataroom.selectedId),
  );

  const firstActivePanel = useCallback((): string => {
    if (dateFilter.isActive) return "date";
    if (dataroom?.enabled && dataroom.selectedId) return PANEL_DATAROOM;
    return "menu";
  }, [dateFilter.isActive, dataroom]);

  const selectSingle = useCallback(
    (filter: SingleSelectFilter, close: () => void) => (id: string) => {
      if (!filter.enabled) return;
      filter.set(id === filter.selectedId ? null : id);
      close();
    },
    [],
  );

  return (
    <FilterPopoverButton
      label={t`Filter visits`}
      isFilterActive={isFilterActive}
      dateFilter={dateFilter}
      initialPanel={firstActivePanel}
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
            onClick={() => openPanel("date")}
          >
            {t`Date`}
          </FilterPopoverMenuItem>
          {dataroom?.enabled ? (
            <FilterPopoverMenuItem
              selected={Boolean(dataroom.selectedId)}
              onClick={() => openPanel(PANEL_DATAROOM)}
            >
              {t`Data room`}
            </FilterPopoverMenuItem>
          ) : null}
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
            selected={agreementFilter.isActive}
            toggle

            onClick={() => {
              agreementFilter.set(agreementFilter.isActive ? null : "1");
              close();
            }}
          >
            {t`Agreement accepted`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={internalFilter.isActive}
            toggle

            onClick={() => {
              internalFilter.set(internalFilter.isActive ? null : "1");
              close();
            }}
          >
            {t`Internal viewer`}
          </FilterPopoverMenuItem>
        </>
      )}
      renderPanel={({ panel, close }) =>
        panel === PANEL_DATAROOM && dataroom?.enabled ? (
          <SelectFilterPanel
            options={dataroom.options}
            selectedId={dataroom.selectedId}
            onSelect={selectSingle(dataroom, close)}
            searchPlaceholder={t`Search data rooms…`}
            emptyLabel={t`No data rooms found.`}
          />
        ) : null
      }
    />
  );
}
