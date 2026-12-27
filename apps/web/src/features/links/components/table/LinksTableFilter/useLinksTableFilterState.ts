"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { parseAccessInput } from "@hvelv/shared/lib/accessList";

import type { FilterCheckboxOption } from "@/components/common/filterPopoverCheckboxList";
import { usePickerRange, type LinkListFilters } from "@/features/content";
import type { LinkAdvancedSubview } from "@/features/links/components/fields/LinkAdvancedFilterPanel";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  LINK_ALLOW_DOWNLOAD_FILTER,
  LINK_AUDIENCE_FILTER,
  LINK_EXPIRATION_FILTER,
  LINK_STATUS_FILTER,
  type LinkDownloadFilter,
  type LinkExpiresFilter,
  type LinkRoomAudienceFilter,
  type LinkStatusFilter,
} from "@/lib/constants/linkFilters";
import { pickerFromUtc } from "@/lib/localization/pickerUtc";

export type FilterPanel =
  | "menu"
  | "advanced"
  | "created"
  | "expires"
  | "dataroomAudience"
  | "status"
  | "expiration"
  | "download"
  | "domain"
  | "tag";

export type FilterMenuEntry = {
  label: string;
  panel: FilterPanel;
};

interface TableFilterOptions {
  filters: LinkListFilters;
  domainOptions: Array<{ id: string; label: string }>;
  showDataroomAudienceFilter?: boolean | undefined;
  isFilterActive?: boolean | undefined;
}

export function useLinksTableFilterState({
  filters,
  domainOptions,
  showDataroomAudienceFilter = false,
  isFilterActive: isFilterActiveProp,
}: TableFilterOptions) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const { created, expires, facets, isAnyFilterActive, clearAllFilters } =
    filters;
  const isFilterActive = isFilterActiveProp ?? isAnyFilterActive;

  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<FilterPanel>("menu");
  const [draftAccessListQuery, setDraftAccessListQuery] = useState("");
  const [advancedSubview, setAdvancedSubview] =
    useState<LinkAdvancedSubview>("options");
  const {
    draftRange,
    setDraftRange,
    resetDraft,
    initDraft,
    commitDraft,
    canApply,
    hasDraftSelection,
  } = usePickerRange();

  const activeDateFilter =
    panel === "expires" ? expires : panel === "created" ? created : null;

  const dataroomAudienceOptions = useMemo(
    (): FilterCheckboxOption<LinkRoomAudienceFilter>[] => [
      {
        value: LINK_AUDIENCE_FILTER.GENERAL,
        label: t`General links`,
      },
      {
        value: LINK_AUDIENCE_FILTER.GROUP,
        label: t`Group links`,
      },
    ],
    [t],
  );

  const statusOptions = useMemo(
    (): FilterCheckboxOption<LinkStatusFilter>[] => [
      { value: LINK_STATUS_FILTER.ACTIVE, label: t`Active` },
      { value: LINK_STATUS_FILTER.INACTIVE, label: t`Inactive` },
    ],
    [t],
  );

  const expirationOptions = useMemo(
    (): FilterCheckboxOption<LinkExpiresFilter>[] => [
      { value: LINK_EXPIRATION_FILTER.EXPIRED, label: t`Expired` },
      { value: LINK_EXPIRATION_FILTER.NO_EXPIRY, label: t`No expiration` },
      { value: LINK_EXPIRATION_FILTER.SCHEDULED, label: t`Scheduled` },
    ],
    [t],
  );

  const downloadOptions = useMemo(
    (): FilterCheckboxOption<LinkDownloadFilter>[] => [
      {
        value: LINK_ALLOW_DOWNLOAD_FILTER.ALLOWED,
        label: t`Download allowed`,
      },
      {
        value: LINK_ALLOW_DOWNLOAD_FILTER.NOT_ALLOWED,
        label: t`Download not allowed`,
      },
    ],
    [t],
  );

  const domainCheckboxOptions = useMemo(
    () =>
      domainOptions.map((option) => ({
        value: option.id,
        label: option.label,
      })),
    [domainOptions],
  );

  const filterMenuEntries = useMemo((): FilterMenuEntry[] => {
    const basicEntries: FilterMenuEntry[] = [
      { label: t`Created date`, panel: "created" },
      { label: t`Custom domain`, panel: "domain" },
      { label: t`Download allowed`, panel: "download" },
      { label: t`Expires date`, panel: "expires" },
      { label: t`Expiration state`, panel: "expiration" },
      { label: t`Status`, panel: "status" },
      { label: t`Tag`, panel: "tag" },
    ];
    if (showDataroomAudienceFilter) {
      basicEntries.push({ label: t`Link type`, panel: "dataroomAudience" });
    }
    basicEntries.sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
    );
    return [...basicEntries, { label: t`Advanced`, panel: "advanced" }];
  }, [showDataroomAudienceFilter, t]);

  const dataroomAudienceSelected = useMemo(
    () => new Set(facets.dataroomAudience.values),
    [facets.dataroomAudience.values],
  );
  const statusSelected = useMemo(
    () => new Set(facets.status.values),
    [facets.status.values],
  );
  const expirationSelected = useMemo(
    () => new Set(facets.expiration.values),
    [facets.expiration.values],
  );
  const downloadSelected = useMemo(
    () => new Set(facets.allowDownload.values),
    [facets.allowDownload.values],
  );
  const domainSelected = useMemo(
    () => new Set(facets.domain.values),
    [facets.domain.values],
  );

  const resetPanelState = useCallback(() => {
    setPanel("menu");
    setAdvancedSubview("options");
    resetDraft();
    setDraftAccessListQuery("");
  }, [resetDraft]);

  const handlePanelBack = useCallback(() => {
    if (panel === "advanced" && advancedSubview !== "options") {
      setAdvancedSubview("options");
      return;
    }
    resetPanelState();
  }, [advancedSubview, panel, resetPanelState]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (!nextOpen) {
        resetPanelState();
      }
    },
    [resetPanelState],
  );

  const openFilterPanel = useCallback(
    (nextPanel: FilterPanel) => {
      if (nextPanel === "created" || nextPanel === "expires") {
        const dateController = nextPanel === "expires" ? expires : created;
        initDraft(
          pickerFromUtc(dateController.fromIso, dateController.toIso, timeZone),
        );
      }
      if (nextPanel === "advanced") {
        setAdvancedSubview("options");
      }
      setPanel(nextPanel);
    },
    [created, expires, initDraft, timeZone],
  );

  const handleApplyDate = useCallback(() => {
    if (!activeDateFilter) return;

    const committed = commitDraft(timeZone);
    if (!committed) return;

    activeDateFilter.applyDateFilter(committed.fromIso, committed.toIso);
    setOpen(false);
    resetPanelState();
  }, [activeDateFilter, commitDraft, resetPanelState, timeZone]);

  const handleClearDatePanel = useCallback(() => {
    if (!activeDateFilter) return;

    activeDateFilter.clearDateFilter();
    setOpen(false);
    resetPanelState();
  }, [activeDateFilter, resetPanelState]);

  const handleApplyAccessListQuery = useCallback(() => {
    const value = parseAccessInput(draftAccessListQuery).valid.join(", ");
    if (advancedSubview === "allowList") {
      facets.allowListQuery.apply(value);
    } else if (advancedSubview === "blockList") {
      facets.blockListQuery.apply(value);
    }
    setOpen(false);
    resetPanelState();
  }, [
    advancedSubview,
    draftAccessListQuery,
    facets.allowListQuery,
    facets.blockListQuery,
    resetPanelState,
  ]);

  const handleClearAllAdvanced = useCallback(() => {
    facets.advanced.clear();
    facets.allowListQuery.clear();
    facets.blockListQuery.clear();
    setDraftAccessListQuery("");
  }, [facets.advanced, facets.allowListQuery, facets.blockListQuery]);

  return {
    timeZone,
    open,
    setOpen,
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
  };
}
