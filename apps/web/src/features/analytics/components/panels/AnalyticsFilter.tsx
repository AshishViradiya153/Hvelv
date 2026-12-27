"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@hvelv/ui/components/command";
import { ContentFilterIcon } from "@hvelv/ui/components/icons/ContentFilterIcon";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import { ScrollText } from "@hvelv/ui/components/scrollText";

import {
  FilterPopoverMenuColumn,
  FilterPopoverMenuItem,
} from "@/components/common/filterPopoverMenu";
import { RangeFilterCalendar } from "@/components/common/rangeFilterCalendar";
import useViewerOptions from "@/features/analytics/hooks/query/overview/useViewerOptions";
import type { AnalyticsDataroomFilter } from "@/features/analytics/hooks/useAnalyticsDataroomFilter";
import {
  useViewerFilter,
  type ViewerFilter,
} from "@/features/analytics/hooks/useViewerFilter";
import { ANON_VIEWER } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import {
  dateFilterTimestamps,
  SelectFilterPanel,
  useDateFilter,
  usePickerRange,
  useVerifiedFilter,
  type DateFilterController,
  type VerifiedFilter,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { pickerFromUtc } from "@/lib/localization/pickerUtc";
import type { OrgScope } from "@/lib/query/orgScope";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";

const PANEL_DATAROOM = "dataroom";

type FilterPanel = "menu" | "date" | "viewer" | "dataroom";

type ViewerFilterOption = {
  value: string;
  label: string;
  visitCount: number;
};

export type AnalyticsFilterProps = OrgScope & {
  documentId: string;
  excludeInternal?: boolean | undefined;
  onExcludeInternalChange?: ((value: boolean) => void) | undefined;
  showRangeFilters?: boolean | undefined;
  showViewerFilter?: boolean | undefined;
  allowVerified?: boolean | undefined;
  dataroomId?: string | undefined;
  dataroom?: AnalyticsDataroomFilter | undefined;
  groupId?: string | undefined;
  dateFilter?: DateFilterController | undefined;
  verified?: VerifiedFilter | undefined;
  viewer?: ViewerFilter | undefined;
};

function ViewerPanel({
  organizationSlug,
  organizationId,
  documentId,
  since,
  until,
  excludeInternal,
  dataroomId,
  groupId,
  enabled,
  selectedEmails,
  setSelectedEmails,
  clearViewerFilter,
}: OrgScope & {
  documentId: string;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal: boolean;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  enabled: boolean;
  selectedEmails: string[];
  setSelectedEmails: (emails: string[]) => void;
  clearViewerFilter: () => void;
}) {
  const { t } = useLingui();
  const isActive = selectedEmails.length > 0;

  const { viewers, setSearch, isPending } = useViewerOptions({
    organizationSlug,
    organizationId,
    documentId,
    since,
    until,
    excludeInternal,
    dataroomId,
    groupId,
    selectedEmails,
    enabled,
  });

  const options: ViewerFilterOption[] = useMemo(
    () =>
      viewers.map((viewer) => ({
        value: viewer.value,
        label:
          viewer.value === ANON_VIEWER ? t`Anonymous viewer` : viewer.label,
        visitCount: viewer.visitCount,
      })),
    [viewers, t],
  );

  const selectedSet = useMemo(() => new Set(selectedEmails), [selectedEmails]);

  const onItemSelect = useCallback(
    (option: ViewerFilterOption, isSelected: boolean) => {
      const next = new Set(selectedEmails);
      if (isSelected) {
        next.delete(option.value);
      } else {
        next.add(option.value);
      }
      setSelectedEmails(Array.from(next));
    },
    [selectedEmails, setSelectedEmails],
  );

  return (
    <div className="w-72 border-l">
      <Command shouldFilter={false}>
        <CommandInput
          placeholder={t`Search viewers…`}
          onValueChange={setSearch}
        />
        <CommandList className="max-h-72">
          <CommandEmpty>
            {isPending ? t`Loading viewers…` : t`No viewers found`}
          </CommandEmpty>
          <CommandGroup>
            {options.map((option) => {
              const isSelected = selectedSet.has(option.value);
              return (
                <CommandItem
                  key={option.value}
                  value={option.label}
                  onSelect={() => onItemSelect(option, isSelected)}
                >
                  <Checkbox
                    checked={isSelected}
                    tabIndex={-1}
                    aria-hidden
                    className="pointer-events-none"
                  />
                  <ScrollText className="flex-1">{option.label}</ScrollText>
                  {option.visitCount > 0 ? (
                    <span className="text-muted-foreground ml-2 shrink-0 text-xs tabular-nums">
                      {option.visitCount}
                    </span>
                  ) : null}
                </CommandItem>
              );
            })}
          </CommandGroup>
          {isActive ? (
            <>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem
                  onSelect={clearViewerFilter}
                  className="justify-center text-center"
                >
                  {t`Clear viewers`}
                </CommandItem>
              </CommandGroup>
            </>
          ) : null}
        </CommandList>
      </Command>
    </div>
  );
}

export function AnalyticsFilter({
  organizationSlug,
  organizationId,
  documentId,
  excludeInternal = false,
  onExcludeInternalChange,
  showRangeFilters = true,
  showViewerFilter = true,
  allowVerified = true,
  dataroomId,
  dataroom,
  groupId,
  dateFilter: dateFilterProp,
  verified: verifiedProp,
  viewer: viewerProp,
}: AnalyticsFilterProps) {
  const { t } = useLingui();
  const messages = useAnalyticsChartMessages();
  const timeZone = useResolvedTimezone();
  const internalDateFilter = useDateFilter("documentAnalytics");
  const {
    fromIso,
    toIso,
    isActive: isDateActive,
    applyDateFilter,
    clearDateFilter,
  } = dateFilterProp ?? internalDateFilter;
  const { since, until } = useMemo(
    () =>
      dateFilterTimestamps({
        fromIso: fromIso ?? undefined,
        toIso: toIso ?? undefined,
      }) ?? {},
    [fromIso, toIso],
  );
  const defaultVerified = useVerifiedFilter("documentAnalytics");
  const defaultViewer = useViewerFilter();
  const verifiedFilter = verifiedProp ?? defaultVerified;
  const {
    selectedEmails,
    isActive: isViewerActive,
    setSelectedEmails,
    clearViewerFilter,
  } = viewerProp ?? defaultViewer;

  const isFilterActive =
    (showRangeFilters &&
      (isDateActive ||
        (showViewerFilter && isViewerActive) ||
        (allowVerified && verifiedFilter.isActive))) ||
    (excludeInternal && Boolean(onExcludeInternalChange)) ||
    Boolean(dataroom?.enabled && dataroom.selectedId);

  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<FilterPanel>("menu");

  const {
    draftRange,
    setDraftRange,
    resetDraft,
    initDraft,
    commitDraft,
    canApply,
    hasDraftSelection,
  } = usePickerRange();

  const appliedPickerRange = useMemo(
    () => pickerFromUtc(fromIso, toIso, timeZone),
    [fromIso, toIso, timeZone],
  );

  const resetPanelState = useCallback(() => {
    setPanel("menu");
    resetDraft();
  }, [resetDraft]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (!nextOpen) {
        resetPanelState();
      } else if (dataroom?.enabled && dataroom.selectedId) {
        setPanel(PANEL_DATAROOM);
      }
    },
    [dataroom?.enabled, dataroom?.selectedId, resetPanelState],
  );

  const handleOpenDatePanel = useCallback(() => {
    initDraft(appliedPickerRange);
    setPanel("date");
  }, [appliedPickerRange, initDraft]);

  const handleOpenViewerPanel = useCallback(() => {
    setPanel("viewer");
  }, []);

  const handleOpenDataroomPanel = useCallback(() => {
    setPanel(PANEL_DATAROOM);
  }, []);

  const selectDataroom = useCallback(
    (id: string) => {
      if (!dataroom?.enabled) return;
      dataroom.set(id === dataroom.selectedId ? null : id);
      setOpen(false);
      resetPanelState();
    },
    [dataroom, resetPanelState],
  );

  const handleApplyDate = useCallback(() => {
    const committed = commitDraft(timeZone);
    if (!committed) return;

    applyDateFilter(committed.fromIso, committed.toIso);
    setOpen(false);
    resetPanelState();
  }, [applyDateFilter, commitDraft, resetPanelState, timeZone]);

  const handleClearDate = useCallback(() => {
    clearDateFilter();
    setOpen(false);
    resetPanelState();
  }, [clearDateFilter, resetPanelState]);

  const handleClearAll = useCallback(() => {
    clearDateFilter();
    clearViewerFilter();
    verifiedFilter.clear();
    onExcludeInternalChange?.(false);
    dataroom?.set(null);
    setOpen(false);
    resetPanelState();
  }, [
    clearDateFilter,
    clearViewerFilter,
    dataroom,
    onExcludeInternalChange,
    resetPanelState,
    verifiedFilter,
  ]);

  const handleToggleVerified = useCallback(() => {
    verifiedFilter.toggle();
    setOpen(false);
    resetPanelState();
  }, [resetPanelState, verifiedFilter]);

  const toggleInternal = useCallback(() => {
    onExcludeInternalChange?.(!excludeInternal);
    setOpen(false);
    resetPanelState();
  }, [excludeInternal, onExcludeInternalChange, resetPanelState]);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className={isFilterActive ? "border-primary" : "border-dashed"}
          aria-label={t`Filter`}
          tooltip={t`Filter`}
          icon={<ContentFilterIcon className="h-4 w-4" />}
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <div className="flex">
          <FilterPopoverMenuColumn>
            {onExcludeInternalChange ? (
              <FilterPopoverMenuItem
                selected={excludeInternal}
                toggle
                onClick={toggleInternal}
              >
                {messages.excludeInternalVisitors}
              </FilterPopoverMenuItem>
            ) : null}
            {dataroom?.enabled ? (
              <FilterPopoverMenuItem
                selected={Boolean(dataroom.selectedId)}
                onClick={handleOpenDataroomPanel}
              >
                {t`Data room`}
              </FilterPopoverMenuItem>
            ) : null}
            {showRangeFilters ? (
              <>
                {allowVerified ? (
                  <FilterPopoverMenuItem
                    selected={verifiedFilter.isActive}
                    toggle
                    onClick={handleToggleVerified}
                  >
                    {t`Verified viewer`}
                  </FilterPopoverMenuItem>
                ) : null}
                <FilterPopoverMenuItem
                  selected={panel === "date"}
                  onClick={handleOpenDatePanel}
                >
                  {t`Date`}
                </FilterPopoverMenuItem>
                {showViewerFilter ? (
                  <FilterPopoverMenuItem
                    selected={panel === "viewer"}
                    onClick={handleOpenViewerPanel}
                  >
                    {t`Viewer`}
                  </FilterPopoverMenuItem>
                ) : null}
              </>
            ) : null}
            {isFilterActive ? (
              <FilterPopoverMenuItem muted onClick={handleClearAll}>
                {t`Clear`}
              </FilterPopoverMenuItem>
            ) : null}
          </FilterPopoverMenuColumn>

          {panel === "date" && showRangeFilters ? (
            <RangeFilterCalendar
              selected={draftRange}
              onSelect={setDraftRange}
              onApply={handleApplyDate}
              onClear={handleClearDate}
              applyLabel={t`Apply`}
              clearLabel={t`Clear`}
              applyDisabled={!canApply}
              clearDisabled={!isDateActive && !hasDraftSelection}
            />
          ) : null}

          {panel === "viewer" && showRangeFilters ? (
            <ViewerPanel
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              documentId={documentId}
              since={since}
              until={until}
              excludeInternal={excludeInternal}
              dataroomId={dataroomId}
              groupId={groupId}
              enabled={open}
              selectedEmails={selectedEmails}
              setSelectedEmails={setSelectedEmails}
              clearViewerFilter={clearViewerFilter}
            />
          ) : null}

          {panel === PANEL_DATAROOM && dataroom?.enabled ? (
            <SelectFilterPanel
              options={dataroom.options}
              selectedId={dataroom.selectedId}
              onSelect={selectDataroom}
              searchPlaceholder={t`Search data rooms…`}
              emptyLabel={t`No data rooms found.`}
            />
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
