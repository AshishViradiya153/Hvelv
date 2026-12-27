"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import {
  useViewerFilter,
  type ViewerFilter,
} from "@/features/analytics/hooks/useViewerFilter";
import { ANON_VIEWER } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import {
  useActiveFilters,
  type DateFilterController,
  type VerifiedFilter,
} from "@/features/content";
import {
  createActiveFilterChip,
  mergeActiveFilterItems,
} from "@/lib/filters/activeFilterItems";

export function useFilterItems(
  dateFilter: DateFilterController,
  verified?: VerifiedFilter,
  viewer?: ViewerFilter,
): {
  items: TableActiveFilter[];
  clearAll: () => void;
} {
  const { t } = useLingui();
  const defaultViewer = useViewerFilter();
  const {
    selectedEmails,
    isActive: isViewerActive,
    removeViewerEmail,
    clearViewerFilter,
  } = viewer ?? defaultViewer;

  const { items: dateItems, clearAll: clearDateFilter } = useActiveFilters(
    dateFilter,
    {
      id: "analytics-date",
      dateLabel: t`Date`,
      removeTooltip: t`Remove date filter`,
    },
    verified,
  );

  const viewerItems = useMemo((): TableActiveFilter[] => {
    if (!isViewerActive) return [];

    return selectedEmails.map((email) => {
      const displayEmail = email === ANON_VIEWER ? t`Anonymous viewer` : email;

      return createActiveFilterChip(
        `analytics-viewer-${email}`,
        `${t`Viewer`}: ${displayEmail}`,
        () => removeViewerEmail(email),
        { removeTooltip: t`Remove viewer filter` },
      );
    });
  }, [isViewerActive, removeViewerEmail, selectedEmails, t]);

  const items = useMemo(
    () => mergeActiveFilterItems(dateItems, viewerItems),
    [dateItems, viewerItems],
  );

  const clearAll = useCallback(() => {
    clearDateFilter();
    clearViewerFilter();
  }, [clearDateFilter, clearViewerFilter]);

  return { items, clearAll };
}
