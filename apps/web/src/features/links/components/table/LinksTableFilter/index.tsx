"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ListFilter } from "@hvelv/ui/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";

import { FilterCheckboxList } from "@/components/common/filterPopoverCheckboxList";
import {
  FilterPopoverMenuColumn,
  FilterPopoverMenuItem,
} from "@/components/common/filterPopoverMenu";
import { RangeFilterWithPresets } from "@/components/common/rangeFilterWithPresets";
import { SelectFilterPanel, type LinkListFilters } from "@/features/content";
import { LinkAdvancedFilterPanel } from "@/features/links/components/fields/LinkAdvancedFilterPanel";
import type {
  LinkDownloadFilter,
  LinkExpiresFilter,
  LinkRoomAudienceFilter,
  LinkStatusFilter,
} from "@/lib/constants/linkFilters";

import { useLinksTableFilterState } from "./useLinksTableFilterState";

type LinksTableFilterProps = {
  filters: LinkListFilters;
  domainOptions: Array<{ id: string; label: string }>;
  tagOptions: Array<{
    id: string;
    name: string;
    color?: string | null | undefined;
  }>;
  showDataroomAudienceFilter?: boolean | undefined;
  isFilterActive?: boolean | undefined;
};

export function LinksTableFilter({
  filters,
  domainOptions,
  tagOptions,
  showDataroomAudienceFilter = false,
  isFilterActive: isFilterActiveProp,
}: LinksTableFilterProps) {
  const { t } = useLingui();
  const { tag, facets } = filters;
  const {
    timeZone,
    open,
    panel,
    advancedSubview,
    setAdvancedSubview,
    draftAccessListQuery,
    setDraftAccessListQuery,
    draftRange,
    setDraftRange,
    canApply,
    hasDraftSelection,
    activeDateFilter,
    isFilterActive,
    dataroomAudienceOptions,
    statusOptions,
    expirationOptions,
    downloadOptions,
    domainCheckboxOptions,
    filterMenuEntries,
    dataroomAudienceSelected,
    statusSelected,
    expirationSelected,
    downloadSelected,
    domainSelected,
    clearAllFilters,
    resetPanelState,
    handlePanelBack,
    handleOpenChange,
    openFilterPanel,
    handleApplyDate,
    handleClearDatePanel,
    handleApplyAccessListQuery,
    handleClearAllAdvanced,
  } = useLinksTableFilterState({
    filters,
    domainOptions,
    showDataroomAudienceFilter,
    isFilterActive: isFilterActiveProp,
  });

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className={isFilterActive ? "border-primary" : "border-dashed"}
          aria-label={t`Filter links`}
          tooltip={isFilterActive ? t`Edit link filters` : t`Filter links`}
          icon={<ListFilter className="h-4 w-4" />}
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <div className="flex">
          {panel === "menu" ? (
            <FilterPopoverMenuColumn>
              {filterMenuEntries.map((entry) => (
                <FilterPopoverMenuItem
                  key={entry.panel}
                  onClick={() => openFilterPanel(entry.panel)}
                >
                  {entry.label}
                </FilterPopoverMenuItem>
              ))}
              {isFilterActive ? (
                <FilterPopoverMenuItem muted onClick={clearAllFilters}>
                  {t`Clear all`}
                </FilterPopoverMenuItem>
              ) : null}
            </FilterPopoverMenuColumn>
          ) : panel !== "created" && panel !== "expires" ? (
            <FilterPopoverMenuColumn>
              <FilterPopoverMenuItem muted onClick={handlePanelBack}>
                {t`Back`}
              </FilterPopoverMenuItem>
            </FilterPopoverMenuColumn>
          ) : null}

          {panel === "dataroomAudience" && showDataroomAudienceFilter ? (
            <FilterCheckboxList<LinkRoomAudienceFilter>
              options={dataroomAudienceOptions}
              selected={dataroomAudienceSelected}
              onToggle={facets.dataroomAudience.toggle}
              onClear={facets.dataroomAudience.clear}
              clearLabel={t`Clear`}
              clearDisabled={!facets.dataroomAudience.isActive}
            />
          ) : null}

          {panel === "status" ? (
            <FilterCheckboxList<LinkStatusFilter>
              options={statusOptions}
              selected={statusSelected}
              onToggle={facets.status.toggle}
              onClear={facets.status.clear}
              clearLabel={t`Clear`}
              clearDisabled={!facets.status.isActive}
            />
          ) : null}

          {panel === "expiration" ? (
            <FilterCheckboxList<LinkExpiresFilter>
              options={expirationOptions}
              selected={expirationSelected}
              onToggle={facets.expiration.toggle}
              onClear={facets.expiration.clear}
              clearLabel={t`Clear`}
              clearDisabled={!facets.expiration.isActive}
            />
          ) : null}

          {panel === "download" ? (
            <FilterCheckboxList<LinkDownloadFilter>
              options={downloadOptions}
              selected={downloadSelected}
              onToggle={facets.allowDownload.toggle}
              onClear={facets.allowDownload.clear}
              clearLabel={t`Clear`}
              clearDisabled={!facets.allowDownload.isActive}
            />
          ) : null}

          {panel === "domain" ? (
            <FilterCheckboxList<string>
              options={domainCheckboxOptions}
              selected={domainSelected}
              onToggle={facets.domain.toggle}
              onClear={facets.domain.clear}
              clearLabel={t`Clear`}
              clearDisabled={!facets.domain.isActive}
            />
          ) : null}

          {panel === "tag" ? (
            <SelectFilterPanel
              multiple
              options={tagOptions}
              selectedIds={tag.selectedIds}
              onToggle={tag.toggle}
              searchPlaceholder={t`Search tags…`}
              emptyLabel={t`No tags found.`}
              showColorDot
            />
          ) : null}

          {panel === "advanced" ? (
            <LinkAdvancedFilterPanel
              filters={filters}
              subview={advancedSubview}
              onSubviewChange={setAdvancedSubview}
              draftAccessListQuery={draftAccessListQuery}
              onAccessQueryChange={setDraftAccessListQuery}
              onApplyAccessListQuery={handleApplyAccessListQuery}
              onClearAllAdvanced={handleClearAllAdvanced}
            />
          ) : null}

          {panel === "created" || panel === "expires" ? (
            <RangeFilterWithPresets
              timeZone={timeZone}
              draftRange={draftRange}
              onDraftRangeChange={setDraftRange}
              onApply={handleApplyDate}
              onClear={handleClearDatePanel}
              onBack={resetPanelState}
              applyLabel={t`Apply`}
              clearLabel={t`Clear`}
              applyDisabled={!canApply}
              clearDisabled={!activeDateFilter?.isActive && !hasDraftSelection}
            />
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
